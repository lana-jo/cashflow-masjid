// Pembentuk CSV. Fungsi murni supaya bisa diuji tanpa database.
//
// Aturan yang dijaga:
// - BOM UTF-8 di awal, agar Excel lokal membaca rupiah dan tanggal benar.
// - Pemisah `;` dipakai bila diminta, karena Excel dengan locale Indonesia
//   memperlakukan koma sebagai desimal.
// - Sel yang memuat pemisah, kutip, atau baris baru dibungkus kutip ganda,
//   dan kutip di dalamnya digandakan. Ini aturan RFC 4180.
// - Nominal ditulis sebagai angka bulat tanpa pemisah ribuan, supaya bisa
//   dijumlahkan di Excel, bukan dibaca sebagai teks.

const BOM = '\uFEFF'

export interface CsvColumn<Row> {
  header: string
  value: (row: Row) => string | number | bigint | null | undefined
}

function escapeCell(value: string | number | bigint | null | undefined, delimiter: string): string {
  if (value === null || value === undefined) return ''

  const raw = value.toString()

  // Nilai yang bisa disalahartikan sebagai formula Excel diawali apostrof.
  // Baris ini mencegah CSV injection: deskripsi transaksi bisa diisi siapa
  // pun yang punya akses admin, dan `=cmd|...` akan dieksekusi Excel.
  const guarded = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw

  const needsQuotes = guarded.includes(delimiter)
    || guarded.includes('"')
    || guarded.includes('\n')
    || guarded.includes('\r')

  if (!needsQuotes) return guarded
  return `"${guarded.replaceAll('"', '""')}"`
}

export function buildCsv<Row>(
  rows: Row[],
  columns: CsvColumn<Row>[],
  options: { delimiter?: ';' | ',' } = {}
): string {
  const delimiter = options.delimiter ?? ';'

  const header = columns.map((column) => escapeCell(column.header, delimiter)).join(delimiter)
  const body = rows.map((row) =>
    columns.map((column) => escapeCell(column.value(row), delimiter)).join(delimiter)
  )

  // Baris baru di akhir berkas: beberapa alat (termasuk Excel) memerlukannya.
  return `${BOM}${[header, ...body].join('\r\n')}\r\n`
}

/** Nama berkas aman: tanpa spasi, garis miring, atau karakter kendali. */
export function safeFileName(parts: string[], extension: string): string {
  const slug = parts
    .join('-')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')

  const date = new Date().toISOString().slice(0, 10)
  return `${slug || 'ekspor'}-${date}.${extension}`
}
