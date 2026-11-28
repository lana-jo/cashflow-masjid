import { defineEventHandler, createError } from 'h3'

/**
 * Informasi donasi untuk halaman /donasi: rekening aktif dan kontak DKM.
 * Dibaca dari view publik dengan anon key.
 */
export default defineEventHandler(async () => {
  const client = useSupabaseClient()

  const [infoResult, accountsResult] = await Promise.all([
    client
      .from('v_public_mosque_info')
      .select('name, name_en, address, contact_phone, contact_email, qris_path, dkm_chair_name')
      .limit(1),
    client
      .from('v_public_bank_accounts')
      .select('bank_name, account_number, account_holder, label')
      .order('sort_order')
  ])

  if (infoResult.error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca info masjid: ${infoResult.error.message}`
    })
  }

  if (accountsResult.error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca rekening: ${accountsResult.error.message}`
    })
  }

  return {
    mosque: infoResult.data?.[0] ?? null,
    bankAccounts: accountsResult.data ?? []
  }
})
