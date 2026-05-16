# Referral System + Payment Type (DP/Lunas)

## Context
Trasmambang needs a referral system so registered users can share unique codes and track which bookings came through them. Additionally, guests should be able to choose between full payment ("lunas") or down payment ("DP") with admin control to enable/disable this option. DP tracking includes a status for whether the remaining balance has been paid.

---

## Feature 1: Referral System

### 1.1 Users collection — add referralCode field
**File:** `src/collections/Users/index.ts`
- Add `referralCode` field: `type: 'text'`, unique, optional
- Admin can set custom code per user
- Add to `defaultColumns`

### 1.2 Bookings collection — add referral fields
**File:** `src/collections/Bookings.ts`
- Add `referralCode`: `type: 'text'`, optional (stores code used by guest)
- Add `referredBy`: `type: 'relationship'`, `relationTo: 'users'`, admin readOnly

### 1.3 Referral validation hook
**New file:** `src/hooks/booking/validateReferral.ts`
- `beforeValidate` hook, only on `create`
- If `referralCode` provided: query Users for matching code → set `referredBy`
- If not found: throw validation error "Kode referral tidak valid"

### 1.4 BookingForm UI
**File:** `src/components/BookingForm/index.tsx`
- Add optional referral code input in Step 3 (collapsible "Punya kode referral?")
- Send `referralCode` in POST body

### 1.5 Validation schema
**File:** `src/lib/validations.ts`
- Add `referralCode: z.string().optional()` to bookingFormSchema

---

## Feature 2: Payment Type (DP/Lunas)

### 2.1 SiteSettings — DP config
**File:** `src/globals/SiteSettings.ts`
- Add collapsible "Pembayaran DP" section:
  - `isDPEnabled`: checkbox, default false
  - `dpPercentage`: number, default 50, min 10, max 90

### 2.2 Bookings collection — payment type fields
**File:** `src/collections/Bookings.ts`
- `paymentType`: select `'full' | 'dp'`, default `'full'`, sidebar
- `dpAmount`: number, readOnly (calculated DP amount)
- `remainingAmount`: number, readOnly (sisa yang harus dibayar)
- `remainingPaymentStatus`: select `'unpaid' | 'confirmed'`, default `'unpaid'`, sidebar
  - Only visible/relevant when `paymentType === 'dp'`

### 2.3 Modify calculatePricing hook
**File:** `src/hooks/booking/calculatePricing.ts`
- After computing `finalPrice` (line 43):
  - If `paymentType === 'dp'` AND `settings.isDPEnabled`:
    - `dpAmount = Math.round(finalPrice * dpPercentage / 100)`
    - `remainingAmount = finalPrice - dpAmount`
    - Use `dpAmount` as base for transferAmount/deduction logic
  - If `paymentType === 'dp'` but DP disabled: override to `'full'`
  - If `'full'`: `dpAmount = 0`, `remainingAmount = 0`, current behavior

### 2.4 Validation schema
**File:** `src/lib/validations.ts`
- Add `paymentType: z.enum(['full', 'dp']).optional().default('full')`

### 2.5 Booking page — pass DP settings
**File:** `src/app/(booking)/booking/page.tsx`
- Fetch and pass `isDPEnabled`, `dpPercentage` to BookingForm

### 2.6 BookingForm UI — payment type selector
**File:** `src/components/BookingForm/index.tsx`
- Add radio buttons in Step 3 (only when `isDPEnabled`):
  - "Bayar Penuh — Rp X.XXX.XXX"
  - "DP 50% — Rp X.XXX.XXX (sisa dibayar saat check-in)"
- Send `paymentType` in POST body

### 2.7 OrderSummary — show DP breakdown
**File:** `src/components/BookingForm/order-summary.tsx`
- When `paymentType === 'dp'`: show DP amount line + "Sisa: Rp X.XXX.XXX"

### 2.8 BookingConfirmation — show DP info
**File:** `src/app/(booking)/b/[id]/BookingConfirmation.tsx`
- Show DP amount as transfer target (not full price)
- Show "Sisa pembayaran: Rp X.XXX.XXX (dibayar saat check-in)"

### 2.9 Notify owner — include payment type
**File:** `src/hooks/booking/notifyOwner.ts`
- Include payment type and DP amount in WhatsApp notification

---

## Implementation Order
1. `SiteSettings.ts` — add DP fields
2. `Users/index.ts` — add referralCode field
3. `Bookings.ts` — add all new fields (referral + DP)
4. `src/lib/validations.ts` — update Zod schema
5. `src/hooks/booking/validateReferral.ts` — new hook
6. `src/hooks/booking/calculatePricing.ts` — modify for DP
7. `src/hooks/booking/notifyOwner.ts` — include DP info
8. `src/app/(booking)/booking/page.tsx` — pass DP settings
9. `src/components/BookingForm/index.tsx` — referral input + payment type selector
10. `src/components/BookingForm/order-summary.tsx` — DP breakdown
11. `src/app/(booking)/b/[id]/BookingConfirmation.tsx` — DP display
12. Run `pnpm payload migrate:create` for DB migration

## Verification
1. Create a user with custom referral code in admin
2. Make a booking with that referral code → verify `referredBy` is set
3. Make a booking with invalid referral code → verify error
4. Enable DP in SiteSettings, set 50%
5. Make a booking choosing DP → verify dpAmount = 50% of finalPrice, transferAmount based on dpAmount
6. Make a booking choosing Lunas → verify full payment behavior unchanged
7. Disable DP → verify radio buttons hidden, DP option unavailable
8. Check admin panel: remainingPaymentStatus visible for DP bookings
