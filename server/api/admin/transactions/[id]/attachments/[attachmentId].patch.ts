import { z } from 'zod'
import { defineEventHandler, getValidatedRouterParams, createError, readValidatedBody } from 'h3'

const idParams = z.object({ id: z.string().uuid() })
const attachmentParams = z.object({ attachmentId: z.string().uuid() })

const patchSchema = z.object({
  // Hanya redaksi yang bisa diubah dari sini. Kapten dan ukuran tidak,
  // karena mengubahnya setelah terbit mengubah arti bukti.
  redactionStatus: z.enum(['pending', 'redacted', 'no_pii']),
  caption: z.string().max(300).optional()
})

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

  const patch: Record<string, unknown> = { redaction_status: body.redactionStatus }
  if (body.caption !== undefined) patch.caption = body.caption

  const { data, error } = await admin
    .from('attachments')
    .update(patch)
    .eq('id', attachmentId)
    .eq('transaction_id', id)
    .select('id, redaction_status')
    .single()

  if (error || !data) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Lampiran tidak ditemukan pada transaksi tersebut'
    })
  }

  return { id: data.id, redactionStatus: data.redaction_status }
})
