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
    console.error('[public/donate]', infoResult.error.message)
    throw createError({
      statusCode: 500,
      statusMessage: 'Gagal memuat info masjid. Coba beberapa saat lagi.'
    })
  }

  if (accountsResult.error) {
    console.error('[public/donate]', accountsResult.error.message)
    throw createError({
      statusCode: 500,
      statusMessage: 'Gagal memuat rekening. Coba beberapa saat lagi.'
    })
  }

  return {
    mosque: infoResult.data?.[0] ?? null,
    bankAccounts: accountsResult.data ?? []
  }
})
