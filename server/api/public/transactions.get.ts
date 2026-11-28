import { z } from 'zod'
import { defineEventHandler, getQuery, createError } from 'h3'

const querySchema = z.object({
  fundCode: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).optional(),
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0)
})

/**
 * Ledger transaksi terbit untuk halaman /transaksi. Dibaca dari view
 * publik dengan anon key. donor_name tidak ada di view, jadi tidak
 * mungkin bocor lewat route ini.
 */
export default defineEventHandler(async (event) => {
  const query = querySchema.parse(getQuery(event))
  const client = useSupabaseClient()

  let builder = client
    .from('v_public_ledger')
    .select(`
      transaction_id, fund_code, category_name, category_name_en,
      type, amount, occurred_on, description, method, created_at
    `, { count: 'exact' })
    .order('occurred_on', { ascending: false })
    .order('created_at', { ascending: false })
    .range(query.offset, query.offset + query.limit - 1)

  if (query.fundCode) {
    builder = builder.eq('fund_code', query.fundCode)
  }
  if (query.month) {
    builder = builder.gte('occurred_on', `${query.month}-01`).lt('occurred_on', nextMonth(query.month))
  }

  const { data, error, count } = await builder

  if (error) {
    // Detail galat hanya di log server; pesan internal tidak ke pengunjung.
    console.error('[public/transactions]', error.message)
    throw createError({
      statusCode: 500,
      statusMessage: 'Gagal memuat transaksi. Coba beberapa saat lagi.'
    })
  }

  const transactions = data ?? []

  // Bukti (thumbnail) per transaksi untuk halaman /transaksi. View publik
  // sudah menyaring: hanya transaksi terbit, bukan soft-delete, lampiran
  // yang bukan 'pending'. ID gambar dipakai lewat
  // /api/public/attachments/[attachmentId], bukan signed URL, supaya
  // cache publik satu hari bisa bekerja (egress 5 GB/bulan).
  const attachmentIds = new Map<string, string[]>()
  if (transactions.length > 0) {
    const { data: attachments, error: attError } = await client
      .from('v_public_attachments')
      .select('attachment_id, transaction_id')
      .in('transaction_id', transactions.map((row) => row.transaction_id))

    if (attError) {
      console.error('[public/transactions:attachments]', attError.message)
      throw createError({
        statusCode: 500,
        statusMessage: 'Gagal memuat bukti transaksi. Coba beberapa saat lagi.'
      })
    }

    for (const att of attachments ?? []) {
      const ids = attachmentIds.get(att.transaction_id) ?? []
      ids.push(att.attachment_id)
      attachmentIds.set(att.transaction_id, ids)
    }
  }

  return {
    transactions: transactions.map((row) => ({
      ...row,
      attachmentIds: attachmentIds.get(row.transaction_id) ?? []
    })),
    total: count ?? 0,
    limit: query.limit,
    offset: query.offset
  }
})

function nextMonth(month: string): string {
  const [yearPart, monthPart] = month.split('-')
  const year = Number(yearPart)
  const monthNumber = Number(monthPart)

  if (!Number.isFinite(year) || !Number.isFinite(monthNumber)) {
    // Tidak mungkin terjadi: querySchema sudah memaksa format YYYY-MM.
    // Dikembalikan apa adanya supaya filter menjadi tidak cocok, bukan
    // menghasilkan tanggal yang salah.
    return month
  }

  const nextYear = monthNumber === 12 ? year + 1 : year
  const nextMonthNumber = monthNumber === 12 ? 1 : monthNumber + 1
  return `${nextYear}-${String(nextMonthNumber).padStart(2, '0')}-01`
}
