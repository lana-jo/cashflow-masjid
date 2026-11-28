import { z } from 'zod'
import { defineEventHandler, getValidatedRouterParams, createError } from 'h3'

const idParams = z.object({ id: z.string().uuid() })

/**
 * Soft delete. Baris tetap ada dengan deleted_at terisi, supaya audit log
 * dan riwayat tidak kehilangan jejak. Periode tertutup ditolak database.
 */
export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParams.parse)

  const admin = useAdminClient()

  const { error } = await admin
    .from('transactions')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
    .is('deleted_at', null)

  if (error) {
    throw createError({
      statusCode: 422,
      statusMessage: `Penghapusan ditolak database: ${error.message}`
    })
  }

  return { ok: true }
})
