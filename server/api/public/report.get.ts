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

    return { month: query.month, funds: data ?? [] }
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
