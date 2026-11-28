import { defineEventHandler, createError } from 'h3'

/**
 * Saldo per dana untuk beranda publik. Dibaca dari view publik dengan
 * anon key; view hanya memuat dana aktif dan transaksi terbit.
 */
export default defineEventHandler(async () => {
  const client = useSupabaseClient()

  const { data, error } = await client
    .from('v_public_balances')
    .select('fund_id, code, name, name_en, kind, description, balance')
    .order('code')

  if (error) {
    throw createError({ statusCode: 500, statusMessage: `Gagal membaca saldo: ${error.message}` })
  }

  return { funds: data ?? [] }
})
