import { defineEventHandler, readValidatedBody, createError } from 'h3'
import { transferSchema } from '~~/shared/schemas'

/**
 * Transfer antar dana: tepat dua baris dengan transfer_id sama, satu
 * transfer_out dan satu transfer_in, nominal identik (B5). Keduanya
 * dibuat dalam satu transaksi database (RPC create_transfer_pair);
 * kalau satu gagal, tidak ada yang tersisa setengah jalan.
 */
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, transferSchema.parse)
  const adminUser = event.context.adminUser as { id: string }

  const admin = useAdminClient()

  const { data: transferId, error } = await admin.rpc('create_transfer_pair', {
    p_from_fund: body.fromFundId,
    p_to_fund: body.toFundId,
    p_amount: body.amount.toString(),
    p_occurred_on: body.occurredOn,
    p_description: body.description,
    p_created_by: adminUser.id
  })

  if (error || !transferId) {
    // B5 menolak dana sama, nominal tidak cocok, atau periode terkunci;
    // pesan trigger diteruskan karena itu pesan bisnis yang sah.
    throw createError({
      statusCode: 422,
      statusMessage: `Transfer ditolak: ${error?.message ?? 'tidak ada transfer_id kembali'}`
    })
  }

  return { transferId }
})
