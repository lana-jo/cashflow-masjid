import { z } from 'zod'
import { defineEventHandler, getValidatedRouterParams, createError, readMultipartFormData } from 'h3'

const idParams = z.object({ id: z.string().uuid() })
const attachmentParams = z.object({ attachmentId: z.string().uuid() })

const MAX_FILE_SIZE = 5 * 1024 * 1024

function detectMime(head: Uint8Array): string | null {
  if (head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46
    && head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50) {
    return 'image/webp'
  }
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
    return 'image/jpeg'
  }
  if (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47
    && head[4] === 0x0d && head[5] === 0x0a && head[6] === 0x1a && head[7] === 0x0a) {
    return 'image/png'
  }
  return null
}

/**
 * Mengganti isi berkas lampiran (dipakai editor blur). Path storage
 * tidak berubah, jadi view publik dan cache tidak perlu tahu. Berkas
 * lama tertimpa: upsert true pada path yang sama. Status redaksi tidak
 * diubah di sini; PATCH terpisah yang mengubahnya, supaya "ganti berkas"
 * dan "setuju terbit" dua keputusan yang berbeda.
 */
export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParams.parse)
  const { attachmentId } = await getValidatedRouterParams(event, attachmentParams.parse)

  const parts = await readMultipartFormData(event)
  const filePart = parts?.find((part) => part.name === 'file')

  if (!filePart?.data?.length) {
    throw createError({ statusCode: 400, statusMessage: 'Berkas tidak ada' })
  }
  if (filePart.data.length > MAX_FILE_SIZE) {
    throw createError({ statusCode: 413, statusMessage: 'Berkas lebih dari 5 MB' })
  }

  const mime = detectMime(filePart.data.subarray(0, 12))
  if (mime === null) {
    throw createError({ statusCode: 415, statusMessage: 'Berkas bukan WebP, JPEG, atau PNG yang sah' })
  }

  const admin = useAdminClient()

  const { data: attachment, error } = await admin
    .from('attachments')
    .select('storage_path, mime')
    .eq('id', attachmentId)
    .eq('transaction_id', id)
    .single()

  if (error || !attachment) {
    throw createError({ statusCode: 404, statusMessage: 'Lampiran tidak ditemukan pada transaksi tersebut' })
  }

  const { error: uploadError } = await admin.storage
    .from('receipts')
    .upload(attachment.storage_path, filePart.data, {
      contentType: mime,
      cacheControl: '31536000',
      upsert: true
    })

  if (uploadError) {
    throw createError({
      statusCode: 502,
      statusMessage: `Gagal mengunggah ke storage: ${uploadError.message}`
    })
  }

  // Mime bisa berubah (PNG asli diblur menjadi WebP hasil kanvas).
  if (mime !== attachment.mime) {
    const { error: mimeError } = await admin
      .from('attachments')
      .update({ mime, size_bytes: filePart.data.length })
      .eq('id', attachmentId)
    if (mimeError) {
      throw createError({ statusCode: 422, statusMessage: `Gagal memperbarui lampiran: ${mimeError.message}` })
    }
  } else {
    await admin
      .from('attachments')
      .update({ size_bytes: filePart.data.length })
      .eq('id', attachmentId)
  }

  return { id: attachmentId, sizeBytes: filePart.data.length }
})
