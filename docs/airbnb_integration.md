# Airbnb Integration — Implementation Plan

## Overview

Integrasi Airbnb ke Trasmambang Homestay platform untuk sinkronisasi ketersediaan (availability) dan mencegah double booking antara direct booking (website) dan Airbnb.

---

## Phase 1: iCal Sync (Calendar Synchronization)

### Tujuan

Sinkronisasi kalender antara Trasmambang website dan Airbnb menggunakan iCal format (.ics) — standar industri yang didukung Airbnb, Booking.com, dll.

### 1.1 Export iCal Feed (Website → Airbnb)

**File baru:** `src/app/api/ical/route.ts`

- Endpoint: `GET /api/ical` (public, no auth)
- Generate file `.ics` dari semua booking yang `confirmed` atau `pending` + blocked dates
- Format: VEVENT per booking dengan DTSTART (checkIn) dan DTEND (checkOut)
- Tambahkan `SUMMARY: Trasmambang Direct Booking` agar admin bisa bedakan di Airbnb calendar
- Set `Cache-Control: no-cache` supaya Airbnb selalu fetch terbaru
- URL ini di-paste ke Airbnb Host Dashboard > Calendar > Import Calendar

**Contoh output:**

```ics
BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Trasmambang Homestay//Booking//EN
BEGIN:VEVENT
DTSTART;VALUE=DATE:20260315
DTEND;VALUE=DATE:20260318
SUMMARY:Direct Booking - TM-2603-001
UID:booking-uuid@trasmambang.com
END:VEVENT
END:VCALENDAR
```

### 1.2 Import iCal Feed (Airbnb → Website)

**File baru:** `src/hooks/ical/syncAirbnb.ts`

- Airbnb menyediakan iCal export URL per listing
- Buat cron job / scheduled task yang fetch iCal URL dari Airbnb setiap 15-30 menit
- Parse VEVENT entries, map ke blocked dates di database
- Simpan sebagai `blocked-dates` collection entries dengan `source: 'airbnb'`

**Update:** `src/collections/BlockedDates.ts`

- Tambah field `source`: `'manual' | 'airbnb' | 'other_ota'`
- Tambah field `externalId`: string (UID dari iCal event)
- Pada sync, hapus blocked dates lama yang `source: 'airbnb'` lalu re-create dari iCal feed
- Jangan hapus yang `source: 'manual'` (admin-set)

### 1.3 Site Settings Update

**Update:** `src/globals/SiteSettings.ts`

Tambah collapsible group "Integrasi Airbnb":

| Field | Type | Keterangan |
|-------|------|------------|
| `isAirbnbSyncEnabled` | checkbox | Toggle sync on/off |
| `airbnbIcalUrl` | text | URL iCal export dari Airbnb |
| `airbnbSyncIntervalMinutes` | number | Interval sync (default 30, min 15) |
| `airbnbListingUrl` | text | Link listing Airbnb (optional, untuk referensi) |

---

## Phase 2: Availability Logic Update

### 2.1 Update checkDateOverlap Hook

**Update:** `src/hooks/booking/checkDateOverlap.ts`

- Saat ini sudah cek bookings + blocked dates
- Pastikan blocked dates dari Airbnb (source: 'airbnb') juga ikut di-query
- Tidak perlu perubahan besar karena sudah query semua blocked dates — cukup pastikan airbnb entries masuk

### 2.2 Update Availability API

**Update:** `src/app/api/availability/route.ts`

- Sudah aggregate bookings + blocked dates
- Pastikan blocked dates dari Airbnb ikut ter-return
- Tambah optional field `source` di response agar frontend bisa bedakan (opsional, untuk visual indicator)

### 2.3 Calendar UI Enhancement (Optional)

**Update:** `src/components/Calendar/`

- Tanggal yang di-block dari Airbnb bisa diberi warna/label berbeda (misal: abu-abu dengan tooltip "Booked via Airbnb")
- Ini opsional tapi membantu user experience

---

## Phase 3: Sync Engine

### 3.1 Cron Job Setup

**File baru:** `src/jobs/syncAirbnbCalendar.ts`

Pendekatan: Payload CMS 3.x mendukung `jobs` queue. Alternatif: Next.js cron via Vercel atau external cron (karena deploy di VPS, bisa pakai system cron).

**Logic:**

```
1. Fetch SiteSettings, cek isAirbnbSyncEnabled
2. Fetch airbnbIcalUrl
3. Parse iCal response
4. Hapus semua blocked-dates WHERE source = 'airbnb'
5. Insert baru dari parsed events
6. Log hasil sync (jumlah dates synced)
```

### 3.2 API Trigger Endpoint

**File baru:** `src/app/api/sync/airbnb/route.ts`

- `POST /api/sync/airbnb` — manual trigger sync (admin only, auth required)
- Berguna untuk testing dan force-sync tanpa nunggu cron
- Return: `{ synced: number, removed: number }`

---

## Phase 4: Admin Dashboard

### 4.1 Airbnb Sync Status

Di admin panel, tampilkan:

- Last sync timestamp
- Jumlah blocked dates dari Airbnb
- Status: connected/disconnected
- Tombol "Sync Now"

### 4.2 Conflict Detection

- Jika ada booking pending di website yang overlap dengan Airbnb blocked date baru → flag/notify admin
- Notifikasi via WhatsApp atau admin panel alert

---

## Database Changes

### blocked_dates table

```sql
ALTER TABLE blocked_dates ADD COLUMN source VARCHAR DEFAULT 'manual';
ALTER TABLE blocked_dates ADD COLUMN external_id VARCHAR;
CREATE INDEX idx_blocked_dates_source ON blocked_dates(source);
```

---

## Implementation Priority

| Step | Task | Effort | Priority |
|------|------|--------|----------|
| 1 | iCal export endpoint (`GET /api/ical`) | Kecil | **P0** |
| 2 | Tambah `source` field ke BlockedDates | Kecil | **P0** |
| 3 | SiteSettings: Airbnb config fields | Kecil | **P0** |
| 4 | iCal import + parse logic | Sedang | **P0** |
| 5 | Cron job / scheduled sync | Sedang | **P1** |
| 6 | Manual sync API endpoint | Kecil | **P1** |
| 7 | Calendar UI indicator | Kecil | **P2** |
| 8 | Admin sync status dashboard | Sedang | **P2** |
| 9 | Conflict detection & alerting | Sedang | **P2** |

---

## Dependencies

- **npm package:** `ical-generator` (untuk export) + `node-ical` atau `ical.js` (untuk parse)
- Tidak perlu Airbnb API key — iCal sync adalah fitur gratis bawaan Airbnb Host

## Risiko & Mitigasi

| Risiko | Mitigasi |
|--------|----------|
| Airbnb iCal delay (update bisa 15-30 menit) | Set sync interval 15 menit + manual sync button |
| Double booking saat window sync | Kirim notif ke admin kalau ada conflict baru |
| iCal URL berubah | Validasi URL saat save settings, alert jika fetch gagal |
| Rate limiting dari Airbnb | Jangan fetch lebih sering dari 15 menit |

---

## Notes

- iCal sync adalah **two-way**: website export → Airbnb import, Airbnb export → website import
- Ini adalah standar industri yang juga dipakai Booking.com, Agoda, VRBO — bisa di-extend untuk OTA lain nanti
- Tidak perlu Airbnb Partner API (yang butuh approval) — cukup iCal yang tersedia untuk semua host
