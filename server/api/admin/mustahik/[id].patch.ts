import { z } from 'zod'
import { defineEventHandler, getValidatedRouterParams, readValidatedBody, createError } from 'h3'
import { updateMustahikSchema } from '~~/shared/zakat-schemas'

const idParams = z.object({ id: z.string().uuid() })

/**
 * Mengubah mustahik. NIK dienkripsi di database lewat RPC
 * update_mustahik_secure(); string kosong menghapus NIK, field yang
 * tidak dikirim tidak berubah.
 */
export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParams.parse)
  const body = await readValidatedBody(event, updateMustahikSchema.parse)

  const admin = useAdminClient()

  const { error } = await admin.rpc('update_mustahik_secure', {
    p_id: id,
    p_name: body.name ?? null,
    p_asnaf: body.asnaf ?? null,
    p_nik: body.nik === undefined ? null : body.nik,
    p_address: body.address ?? null,
    p_phone: body.phone ?? null,
    p_notes: body.notes ?? null,
    p_is_active: body.isActive ?? null
  })

  if (error) {
    throw createError({
      statusCode: 422,
      statusMessage: `Perubahan ditolak database: ${error.message}`
    })
  }

  return { id }
})
