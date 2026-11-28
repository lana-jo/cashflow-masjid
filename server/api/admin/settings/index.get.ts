import { defineEventHandler, createError } from 'h3'

/** Pengaturan masjid dan rekening, untuk halaman Pengaturan admin. */
export default defineEventHandler(async () => {
  const admin = useAdminClient()

  const [settingsResult, accountsResult] = await Promise.all([
    admin
      .from('mosque_settings')
      .select(`
        name, name_en, address, contact_phone, contact_email,
        dkm_chair_name, locale_default, signature_enabled, ledger_start_on
      `)
      .limit(1),
    admin
      .from('bank_accounts')
      .select('id, bank_name, account_number, account_holder, label, is_active, sort_order')
      .order('sort_order')
  ])

  if (settingsResult.error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca pengaturan: ${settingsResult.error.message}`
    })
  }

  if (accountsResult.error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca rekening: ${accountsResult.error.message}`
    })
  }

  return {
    settings: settingsResult.data?.[0] ?? null,
    bankAccounts: accountsResult.data ?? []
  }
})
