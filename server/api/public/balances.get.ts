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
    // Pesan galat internal (nama tabel, status proyek) tidak boleh sampai
    // ke pengunjung anon. Detail hanya di log server.
    console.error('[public/balances]', error.message)
    throw createError({ statusCode: 500, statusMessage: 'Gagal memuat saldo. Coba beberapa saat lagi.' })
  }

  return { funds: data ?? [] }
})
