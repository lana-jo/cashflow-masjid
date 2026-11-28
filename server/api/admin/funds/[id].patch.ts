import { z } from 'zod'
import { defineEventHandler, getValidatedRouterParams, readValidatedBody, createError } from 'h3'
import { updateFundSchema } from '~~/shared/fund-schemas'

const paramsSchema = z.object({ id: z.string().uuid() })

/**
 * Mengubah dana. Dana tidak bisa dihapus bila punya transaksi; cara yang
 * benar adalah menonaktifkannya, sehingga riwayat tetap utuh (SPEC §5).
 */
export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, paramsSchema.parse)
  const body = await readValidatedBody(event, updateFundSchema.parse)
  const admin = useAdminClient()

  const patch: Record<string, unknown> = {}
  if (body.name !== undefined) patch.name = body.name
  if (body.nameEn !== undefined) patch.name_en = body.nameEn
  if (body.description !== undefined) patch.description = body.description
  if (body.isActive !== undefined) patch.is_active = body.isActive
  if (body.sortOrder !== undefined) patch.sort_order = body.sortOrder

  if (Object.keys(patch).length === 0) {
    throw createError({ statusCode: 422, statusMessage: 'Tidak ada kolom yang diubah' })
  }

  const { data, error } = await admin
    .from('funds')
    .update(patch)
    .eq('id', id)
    .select('id')
    .single()

  if (error) {
    throw createError({
      statusCode: 422,
      statusMessage: `Perubahan dana ditolak database: ${error.message}`
    })
  }

  return { id: data?.id }
})
