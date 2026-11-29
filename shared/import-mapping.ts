/**
 * Pemetaan kolom impor dan validasi per baris. Fungsi murni: tidak
 * menyentuh database, tidak membaca berkas. Dipakai pratinjau dan commit,
 * supaya keduanya menilai baris dengan aturan yang sama persis.
 *
 * Aturan yang dijaga (SPEC §8.1):
 * - Header tidak dikenal dilaporkan, tidak ditebak.
 * - Dana/kategori tidak dikenal = galat baris, BUKAN dibuat otomatis.
 *   Membuat kategori diam-diam adalah cara tercepat mengacaukan laporan.
 * - Nominal memakai parseAmount (satu-satunya parser uang).
 * - Tanggal harus YYYY-MM-DD atau dd/mm/yyyy; selain itu galat.
 */

import { parseAmount } from './money'

/** Kolom tujuan yang dikenali impor. Nama di kiri = nama header di berkas. */
export const COLUMN_ROLES = [
  'occurred_on',
  'amount',
  'direction',
  'fund',
  'category',
  'description',
  'method',
  'reference_no',
  'donor_name'
] as const

export type ColumnRole = typeof COLUMN_ROLES[number]

/** Padanan header umum ke peran kolom. Dicocokkan huruf kecil. */
const HEADER_ALIASES: Record<string, ColumnRole> = {
  tanggal: 'occurred_on',
  date: 'occurred_on',
  tgl: 'occurred_on',
  nominal: 'amount',
  jumlah: 'amount',
  amount: 'amount',
  nilai: 'amount',
  jenis: 'direction',
  tipe: 'direction',
  direction: 'direction',
  type: 'direction',
  dana: 'fund',
  fund: 'fund',
  kategori: 'category',
  category: 'category',
  keterangan: 'description',
  deskripsi: 'description',
  description: 'description',
  memo: 'description',
  metode: 'method',
  method: 'method',
  referensi: 'reference_no',
  reference: 'reference_no',
  no_ref: 'reference_no',
  no_referensi: 'reference_no',
  nomor_referensi: 'reference_no',
  donatur: 'donor_name',
  donor: 'donor_name',
  donor_name: 'donor_name'
}

/** Menebak peran kolom dari header. Kolom yang tidak dikenali = null. */
export function suggestMapping(header: string[]): Array<ColumnRole | null> {
  return header.map((name) => {
    const key = name.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_|_$/g, '')
    return HEADER_ALIASES[key] ?? null
  })
}

export interface ImportContext {
  /** Kode atau nama dana yang ada, dipetakan ke id. */
  funds: Array<{ id: string, code: string, name: string }>
  /** Kategori per dana, dipetakan ke id. */
  categories: Array<{ id: string, fund_id: string, name: string, direction: 'income' | 'expense' }>
}

export interface ValidatedRow {
  rowNumber: number
  /** Hasil valid: baris siap disimpan. */
  data?: {
    fundId: string
    categoryId: string
    type: 'income' | 'expense'
    amount: string
    occurredOn: string
    description: string
    donorName: string | null
    method: string | null
    referenceNo: string | null
  }
  /** Galat yang membuat baris dilewati; pesannya menyebut langkah perbaikan. */
  errors: string[]
}

const DATE_SLASH = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/

/**
 * Menormalkan tanggal ke YYYY-MM-DD. Menerima ISO dan dd/mm/yyyy
 * (format yang lazim di Excel Indonesia). Mengembalikan null bila tidak
 * sah, termasuk tanggal yang tidak ada (31/02).
 */
export function normalizeDate(input: string): string | null {
  const value = input.trim()
  if (!value) return null

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T00:00:00Z`)
    if (Number.isNaN(date.getTime())) return null
    // Tolak 2026-02-31 yang di-parse Date menjadi 3 Maret.
    return date.toISOString().slice(0, 10) === value ? value : null
  }

  const match = value.match(DATE_SLASH)
  if (match) {
    const day = Number(match[1])
    const month = Number(match[2])
    const year = Number(match[3])
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    const date = new Date(`${iso}T00:00:00Z`)
    if (Number.isNaN(date.getTime())) return null
    return date.toISOString().slice(0, 10) === iso ? iso : null
  }

  return null
}

/** Menerjemahkan nilai arah: masuk/keluar/income/expense. */
export function normalizeDirection(input: string): 'income' | 'expense' | null {
  const value = input.trim().toLowerCase()
  if (['masuk', 'pemasukan', 'income', 'in', 'kredit', 'cr'].includes(value)) return 'income'
  if (['keluar', 'pengeluaran', 'expense', 'out', 'debit', 'db'].includes(value)) return 'expense'
  return null
}

const VALID_METHODS = new Set(['cash', 'transfer', 'qris', 'other'])

/** Metode opsional: nilai asing menjadi null, bukan galat fatal. */
function normalizeMethod(input: string): string | null {
  const value = input.trim().toLowerCase()
  if (!value) return null
  const aliases: Record<string, string> = {
    tunai: 'cash',
    cash: 'cash',
    transfer: 'transfer',
    bank: 'transfer',
    qris: 'qris',
    qr: 'qris',
    lain: 'other',
    other: 'other'
  }
  const mapped = aliases[value] ?? value
  return VALID_METHODS.has(mapped) ? mapped : null
}

/**
 * Memvalidasi satu baris terhadap konteks dana/kategori. Mengembalikan
 * galat per kolom, bukan berhenti di galat pertama, supaya admin bisa
 * memperbaiki berkasnya sekali jalan.
 */
export function validateRow(
  raw: Record<string, string>,
  mapping: Array<ColumnRole | null>,
  context: ImportContext,
  rowNumber: number
): ValidatedRow {
  const errors: string[] = []
  const get = (role: ColumnRole): string => {
    const index = mapping.indexOf(role)
    if (index < 0) return ''
    const header = Object.keys(raw)[index]
    return header === undefined ? '' : (raw[header] ?? '')
  }

  const occurredOn = normalizeDate(get('occurred_on'))
  if (!occurredOn) errors.push('tanggal tidak sah (pakai YYYY-MM-DD atau dd/mm/yyyy)')

  const amount = parseAmount(get('amount'))
  if (amount === null || amount <= 0n) errors.push('nominal tidak sah atau nol')

  const direction = normalizeDirection(get('direction'))
  if (!direction) errors.push('jenis harus masuk atau keluar')

  const fundText = get('fund').trim()
  const fund = context.funds.find(
    (candidate) =>
      candidate.code.toLowerCase() === fundText.toLowerCase()
      || candidate.name.toLowerCase() === fundText.toLowerCase()
  )
  if (!fundText) errors.push('dana kosong')
  else if (!fund) errors.push(`dana "${fundText}" tidak dikenal (buat dulu di halaman Dana)`)

  const categoryText = get('category').trim()
  let categoryId: string | undefined
  // Kategori kosong tetap dilaporkan walau dana/arah bermasalah: admin
  // perlu tahu SEMUA kolom yang salah dalam satu putaran perbaikan.
  if (!categoryText) {
    errors.push('kategori kosong')
  } else if (fund && direction) {
    const category = context.categories.find(
      (candidate) =>
        candidate.fund_id === fund.id
        && candidate.direction === direction
        && candidate.name.toLowerCase() === categoryText.toLowerCase()
    )
    if (!category) {
      errors.push(`kategori "${categoryText}" tidak ada pada dana itu (buat dulu, impor tidak membuat kategori)`)
    }
    categoryId = category?.id
  }

  if (errors.length > 0 || !fund || !categoryId || !direction || !occurredOn || amount === null) {
    return { rowNumber, errors }
  }

  return {
    rowNumber,
    errors: [],
    data: {
      fundId: fund.id,
      categoryId,
      type: direction,
      amount: amount.toString(),
      occurredOn,
      description: get('description').trim() || (direction === 'expense' ? 'Impor: tanpa keterangan' : ''),
      donorName: get('donor_name').trim() || null,
      method: normalizeMethod(get('method')),
      referenceNo: get('reference_no').trim() || null
    }
  }
}

/** Kunci dedup: sama dengan hash di IMPLEMENTATION §8 butir 6. */
export function dedupKey(row: {
  occurredOn: string
  amount: string
  fundId: string
  description: string
}): string {
  return `${row.occurredOn}|${row.amount}|${row.fundId}|${row.description.toLowerCase().replace(/\s+/g, '')}`
}
