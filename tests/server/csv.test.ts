// Uji pembentuk CSV. Yang diuji adalah hal yang membuat ekspor salah
// secara diam-diam: BOM, kutip, pemisah, dan formula injection.

import { describe, expect, it } from 'vitest'
import { buildCsv, safeFileName, type CsvColumn } from '../../shared/csv'

interface Row { date: string, amount: string, note: string }

const columns: CsvColumn<Row>[] = [
  { header: 'Tanggal', value: (row) => row.date },
  { header: 'Nominal', value: (row) => row.amount },
  { header: 'Keterangan', value: (row) => row.note }
]

describe('buildCsv', () => {
  it('memulai berkas dengan BOM UTF-8', () => {
    const csv = buildCsv<Row>([], columns)
    expect(csv.charCodeAt(0)).toBe(0xFEFF)
  })

  it('memakai titik koma sebagai pemisah bawaan', () => {
    const csv = buildCsv<Row>([], columns)
    expect(csv).toContain('Tanggal;Nominal;Keterangan')
  })

  it('bisa memakai koma bila diminta', () => {
    const csv = buildCsv<Row>([], columns, { delimiter: ',' })
    expect(csv).toContain('Tanggal,Nominal,Keterangan')
  })

  it('mengakhiri baris dengan CRLF', () => {
    const csv = buildCsv<Row>([], columns)
    expect(csv.endsWith('\r\n')).toBe(true)
  })

  it('menulis satu baris data per baris', () => {
    const csv = buildCsv<Row>(
      [{ date: '2029-01-10', amount: '50000', note: 'Infaq' }],
      columns
    )
    expect(csv).toContain('2029-01-10;50000;Infaq')
  })

  it('membungkus sel yang memuat pemisah', () => {
    const csv = buildCsv<Row>(
      [{ date: '2029-01-10', amount: '50000', note: 'infaq; jumat' }],
      columns
    )
    expect(csv).toContain('"infaq; jumat"')
  })

  it('menggandakan kutip di dalam sel', () => {
    const csv = buildCsv<Row>(
      [{ date: '2029-01-10', amount: '50000', note: 'kata "kutip"' }],
      columns
    )
    expect(csv).toContain('"kata ""kutip"""')
  })

  it('membungkus sel yang memuat baris baru', () => {
    const csv = buildCsv<Row>(
      [{ date: '2029-01-10', amount: '50000', note: 'baris satu\nbaris dua' }],
      columns
    )
    expect(csv).toContain('"baris satu\nbaris dua"')
  })

  it('mengosongkan sel null dan undefined', () => {
    const nullable: CsvColumn<{ a: string | null }>[] = [{ header: 'A', value: (row) => row.a }]
    const csv = buildCsv([{ a: null }], nullable)
    expect(csv).toContain('\r\n\r\n')
  })

  it('mengawali nilai mirip formula dengan apostrof', () => {
    // CSV injection: tanpa guard, Excel menjalankan isi sel sebagai formula.
    const csv = buildCsv<Row>(
      [{ date: '2029-01-10', amount: '50000', note: '=cmd|calc' }],
      columns
    )
    expect(csv).toContain("'=cmd|calc")
    expect(csv).not.toContain(';=cmd|calc')
  })

  it('mengawali nilai yang dimulai tanda plus, minus, dan at', () => {
    for (const dangerous of ['+1+1', '-1+1', '@SUM(A1)']) {
      const csv = buildCsv<Row>(
        [{ date: '2029-01-10', amount: '1', note: dangerous }],
        columns
      )
      expect(csv, dangerous).toContain(`'${dangerous}`)
    }
  })

  it('menulis nominal sebagai angka tanpa pemisah ribuan', () => {
    const csv = buildCsv<Row>(
      [{ date: '2029-01-10', amount: '1250000', note: 'besar' }],
      columns
    )
    expect(csv).toContain(';1250000;')
    expect(csv).not.toContain('1.250.000')
  })
})

describe('safeFileName', () => {
  it('menggabungkan bagian dengan tanda hubung', () => {
    expect(safeFileName(['laporan', 'kas'], 'csv')).toMatch(/^laporan-kas-\d{4}-\d{2}-\d{2}\.csv$/)
  })

  it('membuang spasi dan garis miring', () => {
    expect(safeFileName(['kas umum/2029'], 'csv')).toMatch(/^kas-umum-2029-\d{4}-\d{2}-\d{2}\.csv$/)
  })

  it('memakai nama cadangan bila semua bagian kosong', () => {
    expect(safeFileName(['', '///'], 'json')).toMatch(/^ekspor-\d{4}-\d{2}-\d{2}\.json$/)
  })

  it('menghasilkan nama tanpa karakter kendali', () => {
    const name = safeFileName(['a\u0000b'], 'csv')
    expect(name).not.toContain('\u0000')
  })
})
