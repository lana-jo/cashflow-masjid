import { z } from 'zod'
import { defineEventHandler, getValidatedRouterParams, readValidatedBody, createError } from 'h3'
import { updateCategorySchema } from '~~/shared/fund-schemas'

const paramsSchema = z.object({ id: z.string().uuid() })

/**
 * Mengubah kategori. Kategori tidak bisa dihapus bila sudah dipakai
 * transaksi; menonaktifkan mengeluarkannya dari form tanpa merusak riwayat.
 */
export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, paramsSchema.parse)
  const body = await readValidatedBody(event, updateCategorySchema.parse)
  const admin = useAdminClient()

  // Kategori sistem (transfer/penyaluran) dibuat dan dipakai logika
  // otomatis lewat system_key; mengubahnya merusak pencarian berikutnya.
  const { data: existing } = await admin
    .from('categories')
    .select('system_key')
    .eq('id', id)
    .single()

  if (existing?.system_key) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Kategori sistem (transfer/penyaluran) tidak bisa diubah'
    })
  }

  const patch: Record<string, unknown> = {}
  if (body.name !== undefined) patch.name = body.name
  if (body.nameEn !== undefined) patch.name_en = body.nameEn
  if (body.isActive !== undefined) patch.is_active = body.isActive
  if (body.sortOrder !== undefined) patch.sort_order = body.sortOrder

  if (Object.keys(patch).length === 0) {
    throw createError({ statusCode: 422, statusMessage: 'Tidak ada kolom yang diubah' })
  }

  const { data, error } = await admin
    .from('categories')
    .update(patch)
    .eq('id', id)
    .select('id')
    .single()

  if (error) {
    throw createError({
      statusCode: 422,
      statusMessage: `Perubahan kategori ditolak database: ${error.message}`
    })
  }

  return { id: data?.id }
})
