import { defineEventHandler, createError } from 'h3'

/** Daftar foto galeri publik: dokumentasi kegiatan, tanpa data keuangan. */
export default defineEventHandler(async () => {
  const client = useSupabaseClient()

  const { data, error } = await client
    .from('v_public_gallery')
    .select('attachment_id, caption, occurred_on, created_at')
    .limit(60)

  if (error) {
    // Detail hanya di log server; pengunjung tidak perlu nama tabel.
    console.error('[public/gallery]', error.message)
    throw createError({
      statusCode: 500,
      statusMessage: 'Galeri belum bisa dimuat. Coba beberapa saat lagi.'
    })
  }

  return { items: data ?? [] }
})
