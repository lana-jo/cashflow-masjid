import { z } from 'zod'
import { defineEventHandler, getValidatedRouterParams, createError } from 'h3'

const idParams = z.object({ id: z.string().uuid() })

/** Daftar lampiran satu transaksi untuk modal "Bukti" di admin. */
export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParams.parse)

  const admin = useAdminClient()

  const { data, error } = await admin
    .from('attachments')
    .select('id, storage_path, mime, size_bytes, redaction_status, caption, is_gallery, width, height, created_at')
    .eq('transaction_id', id)
    .order('created_at')

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca lampiran: ${error.message}`
    })
  }

  return { attachments: data ?? [] }
})
