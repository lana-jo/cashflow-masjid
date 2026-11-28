import { defineEventHandler, readValidatedBody, createError } from 'h3'
import { createCategorySchema } from '~~/shared/fund-schemas'

/** Menambah kategori milik satu dana. Arah menentukan boleh dipakai transaksi apa. */
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, createCategorySchema.parse)
  const admin = useAdminClient()

  const { data, error } = await admin
    .from('categories')
    .insert({
      fund_id: body.fundId,
      direction: body.direction,
      name: body.name,
      name_en: body.nameEn ?? null,
      sort_order: body.sortOrder
    })
    .select('id')
    .single()

  if (error) {
    throw createError({
      statusCode: 422,
      statusMessage: `Kategori ditolak database: ${error.message}`
    })
  }

  return { id: data?.id }
})
