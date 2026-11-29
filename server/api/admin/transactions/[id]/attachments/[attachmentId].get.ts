import { z } from 'zod'
import { defineEventHandler, getValidatedRouterParams, createError, setHeaders } from 'h3'

const idParams = z.object({ id: z.string().uuid() })
const attachmentParams = z.object({ attachmentId: z.string().uuid() })

/**
 * Membaca isi lampiran untuk editor blur di admin. Server yang membaca
 * objek storage sebagai service role dan meneruskannya: browser admin
 * tidak butuh signed URL dan bucket tetap privat.
 *
 * Dikembalikan sebagai Uint8Array, bukan Blob: h3 tidak men-serialisasi
 * Blob menjadi body biner (ditemukan saat E2E: gambar tidak pernah
 * termuat, canvas tetap 300x150 default). Content-Type dan panjang
 * diset eksplisit.
 *
 * Cache-Control no-store: gambar yang sudah diblur tidak boleh tersisa
 * di cache bersama bila lampiran dihapus kemudian.
 */
export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParams.parse)
  const { attachmentId } = await getValidatedRouterParams(event, attachmentParams.parse)

  const admin = useAdminClient()

  const { data: attachment, error } = await admin
    .from('attachments')
    .select('storage_path, mime')
    .eq('id', attachmentId)
    .eq('transaction_id', id)
    .single()

  if (error || !attachment) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Lampiran tidak ditemukan pada transaksi tersebut'
    })
  }

  const { data: blob, error: downloadError } = await admin.storage
    .from('receipts')
    .download(attachment.storage_path)

  if (downloadError || !blob) {
    throw createError({
      statusCode: 410,
      statusMessage: 'Berkas tidak ada di storage. Lampiran ini yatim dan bisa dihapus.'
    })
  }

  const bytes = new Uint8Array(await blob.arrayBuffer())

  setHeaders(event, {
    'Content-Type': attachment.mime,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'no-store'
  })

  return bytes
})
