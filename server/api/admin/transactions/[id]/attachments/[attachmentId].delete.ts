import { z } from 'zod'
import { defineEventHandler, getValidatedRouterParams, createError } from 'h3'

const idParams = z.object({ id: z.string().uuid() })
const attachmentParams = z.object({ attachmentId: z.string().uuid() })

/**
 * Menghapus satu lampiran: baris database dihapus (trigger B7 menolak
 * bila ini bukti terakhir transaksi terbit di atas Rp1 juta tanpa alasan)
 * dan objek storage dihapus setelahnya. Urutan itu penting: kalau trigger
 * menolak, berkas masih ada dan tidak jadi yatim.
 */
export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParams.parse)
  const { attachmentId } = await getValidatedRouterParams(event, attachmentParams.parse)

  const admin = useAdminClient()

  const { data: attachment, error: readError } = await admin
    .from('attachments')
    .select('storage_path')
    .eq('id', attachmentId)
    .eq('transaction_id', id)
    .single()

  if (readError || !attachment) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Lampiran tidak ditemukan pada transaksi tersebut'
    })
  }

  const { error } = await admin
    .from('attachments')
    .delete()
    .eq('id', attachmentId)
    .eq('transaction_id', id)

  if (error) {
    // check_violation dari trigger B7: bukti terakhir transaksi terbit.
    throw createError({
      statusCode: 422,
      statusMessage: `Lampiran ditolak database: ${error.message}`
    })
  }

  const { error: removeError } = await admin.storage
    .from('receipts')
    .remove([attachment.storage_path])

  if (removeError) {
    // Berkas yatim di storage bukan kegagalan request: baris database
    // sudah bersih dan batas 3 lampiran tidak terpengaruh. Dicatat di
    // respons supaya yang membersihkan tahu path-nya.
    return { id: attachmentId, storageOrphan: attachment.storage_path }
  }

  return { id: attachmentId }
})
