import { z } from 'zod'
import { defineEventHandler, getValidatedRouterParams, createError, setHeaders } from 'h3'

const attachmentParams = z.object({ attachmentId: z.string().uuid() })

/**
 * Gambar bukti untuk halaman publik. Dibaca lewat anon key: view
 * v_public_attachments hanya memuat lampiran transaksi terbit yang sudah
 * melewati redaksi, jadi route ini tunduk pada aturan publik yang sama
 * dengan halaman lain dan tidak bisa dipakai membaca lampiran draft.
 *
 * Objek diteruskan dari storage dengan cache publik satu hari: berkas
 * WebP hasil redaksi tidak berubah setelah terbit, dan egress 5 GB/bulan
 * (D17) tidak boleh habis untuk gambar yang sama berulang kali.
 */
export default defineEventHandler(async (event) => {
  const { attachmentId } = await getValidatedRouterParams(event, attachmentParams.parse)

  const client = useSupabaseClient()

  const { data: attachment, error } = await client
    .from('v_public_attachments')
    .select('storage_path, mime')
    .eq('attachment_id', attachmentId)
    .single()

  if (error || !attachment) {
    // 404, bukan 403: lampiran draft dan yang belum diblur sama-sama
    // tidak terlihat publik; tidak ada alasan membedakan keduanya.
    throw createError({ statusCode: 404, statusMessage: 'Gambar tidak ditemukan' })
  }

  // Kunci baca anon sudah divalidasi RLS; pengambilan objek tetap lewat
  // anon supaya policy storage receipts_public_read ikut diuji di sini.
  const { data: blob, error: downloadError } = await client.storage
    .from('receipts')
    .download(attachment.storage_path)

  if (downloadError || !blob) {
    throw createError({ statusCode: 404, statusMessage: 'Gambar tidak ditemukan' })
  }

  // Uint8Array, bukan Blob: h3 tidak men-serialisasi Blob menjadi body
  // biner (pelajaran dari endpoint admin yang gagal memuat gambar).
  const bytes = new Uint8Array(await blob.arrayBuffer())

  setHeaders(event, {
    'Content-Type': attachment.mime,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'public, max-age=86400, immutable'
  })

  return bytes
})
