import { z } from 'zod'
import { defineEventHandler, readValidatedBody, createError } from 'h3'

const periodSchema = z.object({
  yearMonth: z.string().regex(/^\d{4}-\d{2}$/, 'Format bulan: YYYY-MM')
})

/**
 * Menerbitkan periode yang sudah ditutup. Setelah terbit, periode terlihat
 * publik dan transaksinya terkunci permanen (B3).
 */
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, periodSchema.parse)

  const admin = useAdminClient()

  const { data: period, error: findError } = await admin
    .from('periods')
    .select('id, status')
    .eq('year_month', `${body.yearMonth}-01`)
    .single()

  if (findError || !period) {
    throw createError({
      statusCode: 404,
      statusMessage: `Periode ${body.yearMonth} tidak ditemukan`
    })
  }

  if (period.status !== 'closed') {
    throw createError({
      statusCode: 422,
      statusMessage: `Periode harus ditutup dulu (status sekarang: ${period.status})`
    })
  }

  const { error } = await admin.rpc('publish_period', { p_period_id: period.id })

  if (error) {
    throw createError({
      statusCode: 422,
      statusMessage: `Publikasi ditolak database: ${error.message}`
    })
  }

  return { periodId: period.id, status: 'published' }
})
