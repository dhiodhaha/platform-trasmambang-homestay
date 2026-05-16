import type { CollectionConfig } from 'payload'

import { authenticated } from '../../access/authenticated'

export const Users: CollectionConfig = {
  slug: 'users',
  access: {
    admin: authenticated,
    create: authenticated,
    delete: authenticated,
    read: authenticated,
    update: authenticated,
  },
  admin: {
    defaultColumns: ['name', 'email', 'referralCode'],
    useAsTitle: 'name',
  },
  auth: true,
  fields: [
    {
      name: 'name',
      type: 'text',
    },
    {
      name: 'referralCode',
      type: 'text',
      unique: true,
      index: true,
      admin: {
        description: 'Kode referral unik untuk user ini (contoh: DHAFIN2024)',
      },
    },
  ],
  timestamps: true,
}
