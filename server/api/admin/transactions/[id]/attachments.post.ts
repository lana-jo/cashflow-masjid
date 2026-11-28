import { z } from 'zod'
import { defineEventHandler, getValidatedRouterParams, createError, readMultipartFormData } from 'h3'

const idParams = z.object({ id: z.string().uuid() })

/** Batas keras D17: 5 MB per berkas, 3 foto per transaksi. */
const MAX_FILE_SIZE = 5 * 1024 * 1024
const MAX_ATTACHMENTS = 3

/**
 * Magic bytes, bukan Content-Type. Content-Type bisa dipalsukan klien;
 * isi berkas tidak. WebP: "RIFF....WEBP". JPEG: FF D8 FF. PNG:
 * 89 50 4E 47 0D 0A 1A 0A.
 */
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
 * Unggah bukti transaksi (multipart). Bendahara mengirim berkas hasil
 * kompresi browser (WebP dari canvas, EXIF hilang di sana).
 *
 * Yang dikerjakan di sini:
 *   1. validasi magic bytes dan ukuran (515 adalah pesan untuk berkas
 *      terlalu besar, 415 untuk bukan gambar),
 *   2. batas 3 lampiran per transaksi (ditegakkan ulang di sini supaya
 *      galatnya jelas sebelum trigger database),
 *   3. nama path diacak: {yyyy}/{uuid asli dari database},
 *   4. unggah ke bucket privat 'receipts' sebagai service role,
 *   5. insert baris attachments dengan redaction_status 'pending':
 *      lampiran belum terbit sampai bendahara melewati editor blur.
 *
 * Dimensi minimum 400px (IMPLEMENTATION §6) dibaca dari metadata gambar
 * di browser, bukan di sini; server hanya menyimpan width/height yang
 * dikirim.
 */
export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParams.parse)

  const parts = await readMultipartFormData(event)
  const filePart = parts?.find((part) => part.name === 'file')
  const widthPart = parts?.find((part) => part.name === 'width')
  const heightPart = parts?.find((part) => part.name === 'height')
  const captionPart = parts?.find((part) => part.name === 'caption')

  if (!filePart?.data?.length) {
    throw createError({ statusCode: 400, statusMessage: 'Berkas tidak ada' })
  }

  if (filePart.data.length > MAX_FILE_SIZE) {
    throw createError({
      statusCode: 413,
      statusMessage: 'Berkas lebih dari 5 MB. Kompresi dulu di perangkat ini.'
    })
  }

  const mime = detectMime(filePart.data.subarray(0, 12))
  if (mime === null) {
    throw createError({
      statusCode: 415,
      statusMessage: 'Berkas bukan WebP, JPEG, atau PNG yang sah'
    })
  }

  const admin = useAdminClient()

  // Transaksi harus ada; periode terkunci ditolak trigger database saat
  // insert lampiran? Tidak: B3 mengunci transaksi, lampiran pada transaksi
  // terkunci ditolak di sini supaya pesannya jelas.
  const { data: tx, error: txError } = await admin
    .from('transactions')
    .select('id, status, deleted_at, period_id')
    .eq('id', id)
    .is('deleted_at', null)
    .single()

  if (txError || !tx) {
    throw createError({ statusCode: 404, statusMessage: 'Transaksi tidak ditemukan' })
  }

  if (tx.status === 'published') {
    throw createError({
      statusCode: 422,
      statusMessage: 'Transaksi sudah terbit. Lampiran ditambahkan sebelum diterbitkan.'
    })
  }

  const { count: existing, error: countError } = await admin
    .from('attachments')
    .select('id', { count: 'exact', head: true })
    .eq('transaction_id', id)

  if (countError) {
    throw createError({ statusCode: 500, statusMessage: `Gagal menghitung lampiran: ${countError.message}` })
  }
  if ((existing ?? 0) >= MAX_ATTACHMENTS) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Transaksi ini sudah punya 3 lampiran; batas maksimum tercapai'
    })
  }

  // Id dibuat dulu supaya nama path memakai uuid asli, bukan uuid acak
  // kedua yang tidak tercatat di mana pun. Ekstensi mengikuti mime hasil
  // deteksi, bukan nama berkas dari klien: unggahan uji ber nama .png
  // tetap bisa berisi WebP dari kanvas, dan sebaliknya.
  const extension = mime === 'image/webp' ? 'webp' : mime === 'image/jpeg' ? 'jpg' : 'png'
  const attachmentId = crypto.randomUUID()
  const year = new Date().toISOString().slice(0, 4)
  const storagePath = `${year}/${attachmentId}.${extension}`

  const { error: uploadError } = await admin.storage
    .from('receipts')
    .upload(storagePath, filePart.data, {
      contentType: mime,
      cacheControl: '31536000',
      upsert: false
    })

  if (uploadError) {
    throw createError({
      statusCode: 502,
      statusMessage: `Gagal mengunggah ke storage: ${uploadError.message}`
    })
  }

  const width = widthPart?.data ? Number.parseInt(widthPart.data.toString(), 10) : null
  const height = heightPart?.data ? Number.parseInt(heightPart.data.toString(), 10) : null

  const { error: insertError } = await admin.from('attachments').insert({
    id: attachmentId,
    transaction_id: id,
    storage_path: storagePath,
    mime,
    size_bytes: filePart.data.length,
    width: Number.isFinite(width) ? width : null,
    height: Number.isFinite(height) ? height : null,
    // 'pending' sesuai default, ditulis eksplisit supaya aturan B7
    // (lampiran pending tidak terbit) terbaca di kode juga.
    redaction_status: 'pending',
    caption: captionPart?.data?.toString() || null
  })

  if (insertError) {
    // Baris gagal tersimpan: objek di storage dihapus supaya tidak jadi
    // berkas yatim yang tidak bisa dibaca siapa pun.
    await admin.storage.from('receipts').remove([storagePath])
    throw createError({
      statusCode: 422,
      statusMessage: `Lampiran ditolak database: ${insertError.message}`
    })
  }

  return { id: attachmentId, storagePath, redactionStatus: 'pending' }
})
