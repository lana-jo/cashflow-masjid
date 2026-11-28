import { defineEventHandler, createError } from 'h3'

/**
 * Semua dana (termasuk nonaktif) dan kategorinya, untuk halaman
 * pengelolaan. Berbeda dari /api/admin/funds yang hanya mengembalikan
 * yang aktif untuk form transaksi.
 */
export default defineEventHandler(async () => {
  const admin = useAdminClient()

  const [fundsResult, categoriesResult] = await Promise.all([
    admin
      .from('funds')
      .select('id, code, name, name_en, kind, description, is_active, sort_order')
      .order('sort_order'),
    admin
      .from('categories')
      .select('id, fund_id, direction, name, name_en, is_active, system_key, sort_order')
      .order('sort_order')
  ])

  if (fundsResult.error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca dana: ${fundsResult.error.message}`
    })
  }

  if (categoriesResult.error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca kategori: ${categoriesResult.error.message}`
    })
  }

  return {
    funds: fundsResult.data ?? [],
    categories: categoriesResult.data ?? []
  }
})
