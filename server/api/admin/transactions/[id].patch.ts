import { z } from 'zod'
import { defineEventHandler, getValidatedRouterParams, readValidatedBody, createError } from 'h3'
import { updateTransactionSchema } from '~~/shared/schemas'

const idParams = z.object({ id: z.string().uuid() })

/**
 * Mengedit transaksi. Kolom yang tidak dikirim tidak berubah.
 * Periode terkunci ditolak database (B3); pesannya diteruskan.
 */
export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParams.parse)
  const body = await readValidatedBody(event, updateTransactionSchema.parse)

  const admin = useAdminClient()

  const patch: Record<string, unknown> = {}
  if (body.amount !== undefined) patch.amount = body.amount.toString()
  if (body.description !== undefined) patch.description = body.description
  if (body.donorName !== undefined) patch.donor_name = body.donorName
  if (body.method !== undefined) patch.method = body.method
  if (body.referenceNo !== undefined) patch.reference_no = body.referenceNo
  if (body.occurredOn !== undefined) patch.occurred_on = body.occurredOn
  if (body.status !== undefined) patch.status = body.status
  if (body.noReceiptReason !== undefined) patch.no_receipt_reason = body.noReceiptReason

  if (Object.keys(patch).length === 0) {
    throw createError({ statusCode: 422, statusMessage: 'Tidak ada kolom yang diubah' })
  }

  const { data, error } = await admin
    .from('transactions')
    .update(patch)
    .eq('id', id)
    .select('id')
    .single()

  if (error) {
    // check_period_lock menolak transaksi di periode tertutup dengan pesan
    // jelas; itu diteruskan, bukan disembunyikan sebagai 500.
    throw createError({
      statusCode: 422,
      statusMessage: `Perubahan ditolak database: ${error.message}`
    })
  }

  return { id: data?.id }
})
