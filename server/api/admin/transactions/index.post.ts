import { defineEventHandler, readValidatedBody, createError } from 'h3'
import { createTransactionSchema } from '~~/shared/schemas'

/**
 * Membuat transaksi income/expense/opening.
 * Guard sudah memastikan admin; di sini validasi form dan tulis ke database.
 * Aturan bisnis B1-B6 ditahan database, bukan di sini.
 */
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, createTransactionSchema.parse)
  const adminUser = event.context.adminUser as { id: string }

  const admin = useAdminClient()

  // Kategori harus milik dana yang sama; database menegakkan lewat FK
  // komposit, tetapi diperiksa dulu supaya galatnya jelas.
  const { data: category, error: categoryError } = await admin
    .from('categories')
    .select('id, fund_id, direction')
    .eq('id', body.categoryId)
    .eq('fund_id', body.fundId)
    .single()

  if (categoryError || !category) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Kategori tidak ditemukan pada dana tersebut'
    })
  }

  const direction = body.type === 'expense' ? 'expense' : 'income'
  if (category.direction !== direction) {
    throw createError({
      statusCode: 422,
      statusMessage: `Kategori ini bukan kategori ${direction === 'expense' ? 'pengeluaran' : 'pemasukan'}`
    })
  }

  const { data: created, error } = await admin
    .from('transactions')
    .insert({
      fund_id: body.fundId,
      category_id: body.categoryId,
      type: body.type,
      amount: body.amount.toString(),
      occurred_on: body.occurredOn,
      description: body.description,
      donor_name: body.donorName ?? null,
      method: body.method ?? null,
      reference_no: body.referenceNo ?? null,
      status: body.status,
      created_by: adminUser.id
    })
    .select('id')
    .single()

  if (error) {
    // Pesan Postgres diteruskan karena memuat nama constraint yang bisa
    // ditindaklanjuti (misal periode terkunci, kategori salah arah).
    throw createError({
      statusCode: 422,
      statusMessage: `Transaksi ditolak database: ${error.message}`
    })
  }

  return { id: created?.id }
})
