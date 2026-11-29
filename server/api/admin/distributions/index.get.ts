import { z } from 'zod'
import { defineEventHandler, getQuery, createError } from 'h3'

const listQuery = z.object({
  fundId: z.string().uuid().optional(),
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100)
})

/**
 * Daftar penyaluran zakat untuk admin. Setiap baris join ke mustahik
 * (nama saja, bukan NIK) dan dana, karena laporan penyaluran dibaca
 * bersama nama penerima oleh bendahara.
 */
export default defineEventHandler(async (event) => {
  const query = listQuery.parse(getQuery(event))
  const admin = useAdminClient()

  let builder = admin
    .from('distributions')
    .select(`
      id, asnaf, amount, distributed_on, notes, created_at,
      fund:funds (id, code, name, kind),
      mustahik:mustahik (id, name)
    `)
    .order('distributed_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(query.limit)

  if (query.fundId) builder = builder.eq('fund_id', query.fundId)
  if (query.month) {
    const [year, month] = query.month.split('-').map(Number)
    const next = month === 12 ? `${year! + 1}-01` : `${year}-${String(month! + 1).padStart(2, '0')}`
    builder = builder.gte('distributed_on', `${query.month}-01`).lt('distributed_on', `${next}-01`)
  }

  const { data, error } = await builder

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca penyaluran: ${error.message}`
    })
  }

  return { distributions: data ?? [] }
})
