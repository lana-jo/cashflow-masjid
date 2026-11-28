import { z } from 'zod'
import { defineEventHandler, getQuery, setHeader, createError } from 'h3'
import { buildCsv, safeFileName, type CsvColumn } from '~~/shared/csv'

const querySchema = z.object({
  fundId: z.string().uuid().optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  delimiter: z.enum([';', ',']).default(';')
})

interface ExportRow {
  occurred_on: string
  fund_code: string
  fund_name: string
  category_name: string
  type: string
  amount: string
  description: string
  donor_name: string | null
  method: string | null
  reference_no: string | null
  status: string
}

/**
 * Ekspor CSV transaksi. Dibuat di server karena butuh membaca seluruh
 * baris (bisa ribuan) dan karena berkas ini memuat donor_name, yang hanya
 * boleh keluar untuk admin.
 */
export default defineEventHandler(async (event) => {
  const query = querySchema.parse(getQuery(event))
  const admin = useAdminClient()

  let builder = admin
    .from('transactions')
    .select(`
      occurred_on, amount, description, donor_name, method, reference_no, type, status,
      fund:funds (code, name),
      category:categories (name)
    `)
    .is('deleted_at', null)
    .order('occurred_on', { ascending: true })

  if (query.fundId) builder = builder.eq('fund_id', query.fundId)
  if (query.from) builder = builder.gte('occurred_on', query.from)
  if (query.to) builder = builder.lte('occurred_on', query.to)

  const { data, error } = await builder

  if (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca transaksi untuk ekspor: ${error.message}`
    })
  }

  const rows: ExportRow[] = (data ?? []).map((row) => {
    const fund = row.fund as unknown as { code: string, name: string } | null
    const category = row.category as unknown as { name: string } | null
    return {
      occurred_on: row.occurred_on,
      fund_code: fund?.code ?? '',
      fund_name: fund?.name ?? '',
      category_name: category?.name ?? '',
      type: row.type,
      amount: row.amount,
      description: row.description,
      donor_name: row.donor_name,
      method: row.method,
      reference_no: row.reference_no,
      status: row.status
    }
  })

  const columns: CsvColumn<ExportRow>[] = [
    { header: 'Tanggal', value: (row) => row.occurred_on },
    { header: 'Kode Dana', value: (row) => row.fund_code },
    { header: 'Nama Dana', value: (row) => row.fund_name },
    { header: 'Kategori', value: (row) => row.category_name },
    { header: 'Tipe', value: (row) => row.type },
    // Nominal sebagai angka bulat, tanpa pemisah ribuan, agar bisa dijumlahkan.
    { header: 'Nominal', value: (row) => row.amount },
    { header: 'Keterangan', value: (row) => row.description },
    { header: 'Donatur', value: (row) => row.donor_name },
    { header: 'Metode', value: (row) => row.method },
    { header: 'Referensi', value: (row) => row.reference_no },
    { header: 'Status', value: (row) => row.status }
  ]

  const csv = buildCsv(rows, columns, { delimiter: query.delimiter })

  setHeader(event, 'Content-Type', 'text/csv; charset=utf-8')
  setHeader(
    event,
    'Content-Disposition',
    `attachment; filename="${safeFileName(['transaksi'], 'csv')}"`
  )

  return csv
})
