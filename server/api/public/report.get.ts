import { defineEventHandler, getQuery, createError } from 'h3'
import { z } from 'zod'

const querySchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional()
})

/**
 * Laporan bulanan publik. Membaca view publik lewat anon key, bukan
 * service role, supaya halaman ini tunduk pada RLS yang sama dengan
 * pengunjung mana pun.
 */
export default defineEventHandler(async (event) => {
  const query = querySchema.parse(getQuery(event))
  const client = useSupabaseClient()

  if (query.month) {
    const { data, error } = await client
      .from('v_public_period_funds')
      .select('year_month, code, name, name_en, kind, opening_balance, total_income, total_expense, closing_balance')
      .eq('year_month', `${query.month}-01`)
      .order('code')

    if (error) {
      console.error('[public/report]', error.message)
      throw createError({ statusCode: 500, statusMessage: 'Gagal memuat laporan. Coba beberapa saat lagi.' })
    }

    // Penyaluran zakat bulan ini. View publik tidak memuat nama mustahik
    // (data pribadi); hanya asnaf dan nominal, cukup untuk laporan jamaah.
    const next = nextMonth(query.month)
    const { data: distributions, error: distError } = await client
      .from('v_public_distributions')
      .select('distribution_id, fund_code, asnaf, amount, distributed_on')
      .gte('distributed_on', `${query.month}-01`)
      .lt('distributed_on', next)
      .order('distributed_on')

    if (distError) {
      console.error('[public/report:distributions]', distError.message)
      throw createError({ statusCode: 500, statusMessage: 'Gagal memuat penyaluran. Coba beberapa saat lagi.' })
    }

    return { month: query.month, funds: data ?? [], distributions: distributions ?? [] }
  }

  const { data, error } = await client
    .from('v_public_periods')
    .select('year_month, published_at, notes, signature_hash, signed_by')
    .order('year_month', { ascending: false })
    .limit(60)

  if (error) {
    console.error('[public/report]', error.message)
    throw createError({ statusCode: 500, statusMessage: 'Gagal memuat daftar periode. Coba beberapa saat lagi.' })
  }

  return { periods: data ?? [] }
})

/**
 * Awal bulan berikutnya, untuk rentang setengah terbuka [awal, akhir).
 * Sama seperti helper di transactions.get.ts; sengaja lokal karena dua
 * route ini tidak berbagi modul dan tiga baris tidak sepadan dengan
 * abstraksi bersama.
 */
function nextMonth(month: string): string {
  const [yearPart, monthPart] = month.split('-')
  const year = Number(yearPart)
  const monthNumber = Number(monthPart)

  if (!Number.isFinite(year) || !Number.isFinite(monthNumber)) {
    return month
  }

  const nextYear = monthNumber === 12 ? year + 1 : year
  const nextMonthNumber = monthNumber === 12 ? 1 : monthNumber + 1
  return `${nextYear}-${String(nextMonthNumber).padStart(2, '0')}-01`
}
