import { z } from 'zod'
import { defineEventHandler, getQuery, createError } from 'h3'

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(60).default(24)
})

/** Daftar periode untuk halaman admin, terbaru dulu. */
export default defineEventHandler(async (event) => {
  const query = listQuery.parse(getQuery(event))

  const admin = useAdminClient()

  const { data, error } = await admin
    .from('periods')
    .select(`
      id, year_month, status, closed_at, published_at, notes,
      snapshot:period_fund_snapshots (total_income, total_expense, closing_balance)
    `)
    .order('year_month', { ascending: false })
    .limit(query.limit)

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca periode: ${error.message}`
    })
  }

  return { periods: data ?? [] }
})
