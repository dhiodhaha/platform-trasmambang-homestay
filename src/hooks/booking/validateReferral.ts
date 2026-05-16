import type { CollectionBeforeValidateHook } from 'payload'

export const validateReferral: CollectionBeforeValidateHook = async ({ data, operation, req }) => {
  if (operation !== 'create' || !data?.referralCode) return data

  const code = data.referralCode.trim()
  if (!code) {
    data.referralCode = undefined
    return data
  }

  const { docs: users } = await req.payload.find({
    collection: 'users',
    where: { referralCode: { equals: code } },
    limit: 1,
  })

  if (users.length === 0) {
    throw new Error('Kode referral tidak valid')
  }

  data.referredBy = users[0].id
  return data
}
