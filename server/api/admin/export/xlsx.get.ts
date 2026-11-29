import { z } from 'zod'
import { defineEventHandler, getQuery, setHeader, createError } from 'h3'
import { buildXlsx, safeSheetName, type XlsxSheet } from '~~/shared/xlsx'

const querySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
})

interface TransactionRow {
  occurred_on: string
  amount: string
  type: string
  status: string
  description: string
  donor_name: string | null
  method: string | null
  reference_no: string | null
  fund: { code: string, name: string } | null
  category: { name: string } | null
}

interface BalanceRow {
  code: string
  name: string
  kind: string
  balance: string
}

/**
 * Ekspor XLSX: satu sheet ringkasan (saldo per dana) plus satu sheet
 * transaksi. Dibuat di server karena butuh membaca seluruh baris; berkas
 * memuat donor_name, jadi hanya boleh keluar untuk admin yang sudah lolos
 * guard.
 *
 * XLSX dibentuk oleh shared/xlsx.ts (tanpa dependensi), bukan SheetJS:
 * kebutuhan hanya menulis sel, bukan membaca formula (IMPLEMENTATION §8).
 */
export default defineEventHandler(async (event) => {
  const query = querySchema.parse(getQuery(event))
  const admin = useAdminClient()

  const [balancesResult, transactionsResult] = await Promise.all([
    admin
      .from('v_public_balances')
      .select('code, name, kind, balance')
      .order('code'),
    (async () => {
      let builder = admin
        .from('transactions')
        .select(`
          occurred_on, amount, description, donor_name, method, reference_no, type, status,
          fund:funds (code, name),
          category:categories (name)
        `)
        .is('deleted_at', null)
        .order('occurred_on')
        .order('created_at')

      if (query.from) builder = builder.gte('occurred_on', query.from)
      if (query.to) builder = builder.lte('occurred_on', query.to)
      return builder
    })()
  ])

  if (balancesResult.error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca saldo: ${balancesResult.error.message}`
    })
  }
  if (transactionsResult.error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Gagal membaca transaksi: ${transactionsResult.error.message}`
    })
  }

  const balances = (balancesResult.data ?? []) as BalanceRow[]
  const transactions = (transactionsResult.data ?? []) as unknown as TransactionRow[]

  const balanceSheet: XlsxSheet<BalanceRow> = {
    name: safeSheetName('Ringkasan', 'Ringkasan'),
    columns: [
      { header: 'Kode', value: (row) => row.code },
      { header: 'Dana', value: (row) => row.name },
      { header: 'Jenis', value: (row) => row.kind },
      { header: 'Saldo', value: (row) => row.balance, type: 'number' }
    ],
    rows: balances
  }

  const typeLabels: Record<string, string> = {
    income: 'Masuk',
    expense: 'Keluar',
    opening: 'Saldo awal',
    transfer_in: 'Transfer masuk',
    transfer_out: 'Transfer keluar'
  }

  const transactionSheet: XlsxSheet<TransactionRow> = {
    name: safeSheetName('Transaksi', 'Transaksi'),
    columns: [
      { header: 'Tanggal', value: (row) => row.occurred_on },
      { header: 'Dana', value: (row) => row.fund?.name ?? '' },
      { header: 'Kategori', value: (row) => row.category?.name ?? '' },
      { header: 'Jenis', value: (row) => typeLabels[row.type] ?? row.type },
      { header: 'Nominal', value: (row) => row.amount, type: 'number' },
      { header: 'Keterangan', value: (row) => row.description },
      { header: 'Donatur', value: (row) => row.donor_name ?? '' },
      { header: 'Metode', value: (row) => row.method ?? '' },
      { header: 'Referensi', value: (row) => row.reference_no ?? '' },
      { header: 'Status', value: (row) => row.status }
    ],
    rows: transactions
  }

  const blob = await buildXlsx([balanceSheet, transactionSheet])
  const bytes = new Uint8Array(await blob.arrayBuffer())

  const suffix = query.from || query.to ? `-${query.from ?? 'awal'}-${query.to ?? 'akhir'}` : ''
  setHeader(event, 'Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  setHeader(event, 'Content-Disposition', `attachment; filename="keuangan-masjid${suffix}.xlsx"`)
  setHeader(event, 'Content-Length', String(bytes.byteLength))

  return bytes
})
