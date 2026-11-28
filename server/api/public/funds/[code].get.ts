import { z } from 'zod'
import { defineEventHandler, getValidatedRouterParams, createError } from 'h3'

const paramsSchema = z.object({
  code: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Kode dana berupa slug')
})

/**
 * Satu dana: saldo saat ini dan riwayat 12 bulan terakhir yang terbit.
 * Riwayat diambil dari snapshot, jadi angka yang terbit tidak berubah
 * ketika transaksi lama dikoreksi.
 */
export default defineEventHandler(async (event) => {
  const { code } = await getValidatedRouterParams(event, paramsSchema.parse)
  const client = useSupabaseClient()

  const [balanceResult, historyResult] = await Promise.all([
    client
      .from('v_public_balances')
      .select('fund_id, code, name, name_en, kind, description, balance')
      .eq('code', code)
      .single(),
    client
      .from('v_public_period_funds')
      .select('year_month, opening_balance, total_income, total_expense, closing_balance')
      .eq('code', code)
      .order('year_month', { ascending: false })
      .limit(12)
  ])

  if (balanceResult.error) {
    // PGTXT: kode galat Postgres untuk "tidak ada baris".
    const notFound = balanceResult.error.code === 'PGRST116'
    throw createError({
      statusCode: notFound ? 404 : 500,
      statusMessage: notFound
        ? `Dana ${code} tidak ditemukan atau belum aktif`
        : `Gagal membaca dana: ${balanceResult.error.message}`
    })
  }

  if (historyResult.error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca riwayat: ${historyResult.error.message}`
    })
  }

  return {
    fund: balanceResult.data,
    // Terlama dulu supaya grafik digambar dari kiri ke kanan.
    history: (historyResult.data ?? []).slice().reverse()
  }
})
