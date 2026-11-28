import { defineEventHandler, createError } from 'h3'

/**
 * Daftar dana aktif dan kategorinya, untuk dropdown form transaksi.
 * Hanya yang aktif; riwayat transaksi lama tetap tersimpan walau dinonaktifkan.
 */
export default defineEventHandler(async () => {
  const admin = useAdminClient()

  const { data: funds, error: fundsError } = await admin
    .from('funds')
    .select('id, code, name, name_en, kind')
    .eq('is_active', true)
    .order('sort_order')

  if (fundsError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca dana: ${fundsError.message}`
    })
  }

  const { data: categories, error: categoriesError } = await admin
    .from('categories')
    .select('id, fund_id, direction, name, name_en')
    .eq('is_active', true)
    .order('sort_order')

  if (categoriesError) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca kategori: ${categoriesError.message}`
    })
  }

  return {
    funds: funds ?? [],
    categories: categories ?? []
  }
})
