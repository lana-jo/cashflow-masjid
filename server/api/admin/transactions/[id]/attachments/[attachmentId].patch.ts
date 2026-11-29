import { z } from 'zod'
import { defineEventHandler, getValidatedRouterParams, createError, readValidatedBody } from 'h3'

const idParams = z.object({ id: z.string().uuid() })
const attachmentParams = z.object({ attachmentId: z.string().uuid() })

const patchSchema = z.object({
  redactionStatus: z.enum(['pending', 'redacted', 'no_pii']).optional(),
  caption: z.string().max(300).nullable().optional(),
  // Menandai foto sebagai dokumentasi kegiatan. Foto ini muncul di
  // /galeri publik setelah transaksinya terbit dan redaksinya selesai.
  isGallery: z.boolean().optional()
}).refine(
  (value) => value.redactionStatus !== undefined || value.caption !== undefined || value.isGallery !== undefined,
  { message: 'Tidak ada kolom yang diubah' }
)

/**
 * Mengubah status redaksi satu lampiran. 'pending' berarti belum boleh
 * terbit; 'redacted' berarti sudah diblur di editor; 'no_pii' berarti
 * bendahara memastikan tidak ada data pribadi di dalamnya.
 *
 * Setiap perubahan dari 'pending' berarti editor blur sudah disentuh,
 * sesuai SPEC §6.3 butir 4. Lampiran transaksi yang sudah terbit tidak
 * bisa dikembalikan ke 'pending' tanpa menerbitkan ulang? Bisa, karena
 * view publik langsung menyaring: lampiran pending menghilang dari
 * publik begitu statusnya berubah, dan itu perilaku yang benar bila
 * ada keluhan PII setelah terbit.
 */
export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParams.parse)
  const { attachmentId } = await getValidatedRouterParams(event, attachmentParams.parse)
  const body = await readValidatedBody(event, patchSchema.parse)

  const admin = useAdminClient()

  const patch: Record<string, unknown> = {}
  if (body.redactionStatus !== undefined) patch.redaction_status = body.redactionStatus
  if (body.caption !== undefined) patch.caption = body.caption
  if (body.isGallery !== undefined) patch.is_gallery = body.isGallery

  const { data, error } = await admin
    .from('attachments')
    .update(patch)
    .eq('id', attachmentId)
    .eq('transaction_id', id)
    .select('id, redaction_status, is_gallery')
    .single()

  if (error || !data) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Lampiran tidak ditemukan pada transaksi tersebut'
    })
  }

  return {
    id: data.id,
    redactionStatus: data.redaction_status,
    isGallery: data.is_gallery
  }
})
