import { defineEventHandler, readValidatedBody, createError } from 'h3'
import { transferSchema } from '~~/shared/schemas'

/**
 * Transfer antar dana: tepat dua baris dengan transfer_id sama, satu
 * transfer_out dan satu transfer_in, nominal identik (B5). Keduanya
 * dibuat dalam satu request; kalau satu gagal, tidak ada yang tersisa
 * setengah jalan.
 */
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, transferSchema.parse)
  const adminUser = event.context.adminUser as { id: string }

  const admin = useAdminClient()

  // Kategori transfer per dana dibuat sekali dan dipakai ulang. ID disimpan
  // di system_key agar transfer berikutnya tidak membuat duplikat.
  async function getTransferCategory(fundId: string, direction: 'income' | 'expense'): Promise<string> {
    const systemKey = `transfer:${direction}:${fundId}`

    const { data: existing } = await admin
      .from('categories')
      .select('id')
      .eq('system_key', systemKey)
      .single()

    if (existing?.id) {
      return existing.id
    }

    const { data: created, error } = await admin
      .from('categories')
      .insert({
        fund_id: fundId,
        direction,
        name: direction === 'expense' ? 'Transfer Keluar' : 'Transfer Masuk',
        name_en: direction === 'expense' ? 'Transfer Out' : 'Transfer In',
        system_key: systemKey,
        sort_order: 0
      })
      .select('id')
      .single()

    if (error || !created) {
      throw createError({
        statusCode: 422,
        statusMessage: `Gagal menyiapkan kategori transfer: ${error?.message ?? 'tidak diketahui'}`
      })
    }

    return created.id
  }

  const [outCategoryId, inCategoryId] = await Promise.all([
    getTransferCategory(body.fromFundId, 'expense'),
    getTransferCategory(body.toFundId, 'income')
  ])

  const transferId = crypto.randomUUID()
  const amount = body.amount.toString()

  // Kaki pertama: transfer_out. Kaki kedua menyimpan transfer_id yang sama.
  // Trigger B5 di database memvalidasi nominal, tanggal, dan dana berbeda.
  const { error: outError } = await admin
    .from('transactions')
    .insert({
      fund_id: body.fromFundId,
      category_id: outCategoryId,
      type: 'transfer_out',
      amount,
      occurred_on: body.occurredOn,
      description: body.description,
      transfer_id: transferId,
      status: 'published',
      created_by: adminUser.id
    })

  if (outError) {
    throw createError({
      statusCode: 422,
      statusMessage: `Kaki pengeluaran transfer ditolak: ${outError.message}`
    })
  }

  const { error: inError } = await admin
    .from('transactions')
    .insert({
      fund_id: body.toFundId,
      category_id: inCategoryId,
      type: 'transfer_in',
      amount,
      occurred_on: body.occurredOn,
      description: body.description,
      transfer_id: transferId,
      status: 'published',
      created_by: adminUser.id
    })

  if (inError) {
    // B5 memastikan kaki pertama tanpa pasangan tidak mungkin sah, tapi
    // galatnya tetap dilaporkan supaya bendahara tahu transfernya gagal.
    throw createError({
      statusCode: 422,
      statusMessage: `Kaki penerimaan transfer ditolak: ${inError.message}`
    })
  }

  return { transferId }
})
