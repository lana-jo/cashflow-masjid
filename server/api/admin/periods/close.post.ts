import { z } from 'zod'
import { defineEventHandler, readValidatedBody, createError } from 'h3'

const periodSchema = z.object({
  yearMonth: z.string().regex(/^\d{4}-\d{2}$/, 'Format bulan: YYYY-MM')
})

/**
 * Menutup buku satu bulan. Snapshot dibuat oleh close_period() di database,
 * bukan di sini, supaya angka laporan dan angka kas tidak mungkin berbeda.
 * Menolak bila masih ada transaksi draft (B8) atau periode sudah ditutup.
 */
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, periodSchema.parse)
  const adminUser = event.context.adminUser as { id: string }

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

  if (period.status !== 'open') {
    throw createError({
      statusCode: 422,
      statusMessage: `Periode ${body.yearMonth} berstatus ${period.status}, tidak bisa ditutup lagi`
    })
  }

  // RPC dipanggil sebagai service role setelah guard; fungsi security definer
  // di database yang menegakkan B8 dan menulis snapshot.
  const { error } = await admin.rpc('close_period', { p_period_id: period.id })

  if (error) {
    throw createError({
      statusCode: 422,
      statusMessage: `Tutup buku ditolak database: ${error.message}`
    })
  }

  return { periodId: period.id, status: 'closed', closedBy: adminUser.id }
})
