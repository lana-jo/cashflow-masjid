import { z } from 'zod'
import { defineEventHandler, getQuery, createError } from 'h3'

const listQuery = z.object({
  fundId: z.string().uuid().optional(),
  status: z.enum(['draft', 'published']).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0)
})

/**
 * Daftar transaksi untuk tabel admin. Memuat donor_name karena ini
 * area admin, bukan halaman publik.
 */
export default defineEventHandler(async (event) => {
  const query = listQuery.parse(getQuery(event))

  const admin = useAdminClient()
  let queryBuilder = admin
    .from('transactions')
    .select(`
      id, type, amount, occurred_on, description, donor_name, method,
      reference_no, status, created_at,
      fund:funds (id, code, name),
      category:categories (id, name)
    `)
    .is('deleted_at', null)
    .order('occurred_on', { ascending: false })
    .order('created_at', { ascending: false })
    .range(query.offset, query.offset + query.limit - 1)

  if (query.fundId) {
    queryBuilder = queryBuilder.eq('fund_id', query.fundId)
  }
  if (query.status) {
    queryBuilder = queryBuilder.eq('status', query.status)
  }

  const { data, error } = await queryBuilder

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca transaksi: ${error.message}`
    })
  }

  const transactions = data ?? []

  // Lampiran per transaksi untuk tombol "Bukti" di tabel admin. Satu
  // query tambahan, bukan N+1: daftar maksimum 200 baris.
  const attachmentCounts = new Map<string, number>()
  if (transactions.length > 0) {
    const { data: attachments, error: attError } = await admin
      .from('attachments')
      .select('transaction_id, redaction_status')
      .in('transaction_id', transactions.map((row) => row.id))

    if (attError) {
      throw createError({
        statusCode: 500,
        statusMessage: `Gagal membaca lampiran: ${attError.message}`
      })
    }

    for (const att of attachments ?? []) {
      attachmentCounts.set(att.transaction_id, (attachmentCounts.get(att.transaction_id) ?? 0) + 1)
    }
  }

  return {
    transactions: transactions.map((row) => ({
      ...row,
      attachmentCount: attachmentCounts.get(row.id) ?? 0
    }))
  }
})
