import { describe, expect, it } from 'vitest'
import {
  suggestMapping,
  normalizeDate,
  normalizeDirection,
  validateRow,
  dedupKey,
  type ImportContext
} from '../shared/import-mapping'
import { GsheetUrlError } from '../shared/gsheet-url'

const CONTEXT: ImportContext = {
  funds: [{ id: 'fund-zakat', code: 'zakat', name: 'Zakat Maal' }],
  categories: [
    { id: 'cat-in', fund_id: 'fund-zakat', name: 'Zakat Masuk', direction: 'income' },
    { id: 'cat-out', fund_id: 'fund-zakat', name: 'Penyaluran', direction: 'expense' }
  ]
}

describe('suggestMapping', () => {
  it('mengenali header Indonesia dan Inggris', () => {
    const mapping = suggestMapping(['Tanggal', 'Dana', 'Kategori', 'Jenis', 'Nominal', 'Keterangan'])
    expect(mapping).toEqual(['occurred_on', 'fund', 'category', 'direction', 'amount', 'description'])
  })

  it('mengembalikan null untuk kolom tak dikenal', () => {
    expect(suggestMapping(['Kolom Aneh'])).toEqual([null])
  })

  it('menangani header dengan spasi dan huruf besar', () => {
    expect(suggestMapping(['No Referensi', 'DONATUR'])).toEqual(['reference_no', 'donor_name'])
  })
})

describe('normalizeDate', () => {
  it('menerima ISO', () => {
    expect(normalizeDate('2026-11-05')).toBe('2026-11-05')
  })

  it('menerima dd/mm/yyyy', () => {
    expect(normalizeDate('05/11/2026')).toBe('2026-11-05')
    expect(normalizeDate('5/1/2026')).toBe('2026-01-05')
  })

  it('menolak tanggal yang tidak ada', () => {
    expect(normalizeDate('2026-02-31')).toBeNull()
    expect(normalizeDate('31/02/2026')).toBeNull()
  })

  it('menolak format lain', () => {
    expect(normalizeDate('5 Nov 2026')).toBeNull()
    expect(normalizeDate('')).toBeNull()
  })
})

describe('normalizeDirection', () => {
  it('menerjemahkan istilah umum', () => {
    expect(normalizeDirection('masuk')).toBe('income')
    expect(normalizeDirection('Pemasukan')).toBe('income')
    expect(normalizeDirection('kredit')).toBe('income')
    expect(normalizeDirection('keluar')).toBe('expense')
    expect(normalizeDirection('debit')).toBe('expense')
  })

  it('menolak nilai asing', () => {
    expect(normalizeDirection('transfer')).toBeNull()
  })
})

describe('validateRow', () => {
  const mapping = suggestMapping(['Tanggal', 'Dana', 'Kategori', 'Jenis', 'Nominal', 'Keterangan'])

  it('menerima baris lengkap', () => {
    const result = validateRow(
      { Tanggal: '2026-11-05', Dana: 'zakat', Kategori: 'Zakat Masuk', Jenis: 'masuk', Nominal: '50.000', Keterangan: 'Infaq' },
      mapping,
      CONTEXT,
      2
    )
    expect(result.errors).toEqual([])
    expect(result.data).toMatchObject({
      fundId: 'fund-zakat',
      categoryId: 'cat-in',
      type: 'income',
      amount: '50000',
      occurredOn: '2026-11-05',
      description: 'Infaq'
    })
  })

  it('mencocokkan dana dari nama, bukan hanya kode', () => {
    const result = validateRow(
      { Tanggal: '2026-11-05', Dana: 'Zakat Maal', Kategori: 'zakat masuk', Jenis: 'masuk', Nominal: '1000', Keterangan: '' },
      mapping,
      CONTEXT,
      2
    )
    expect(result.errors).toEqual([])
    expect(result.data?.fundId).toBe('fund-zakat')
  })

  it('melaporkan dana tidak dikenal, tidak membuatnya', () => {
    const result = validateRow(
      { Tanggal: '2026-11-05', Dana: 'dana-baru', Kategori: 'x', Jenis: 'masuk', Nominal: '1000', Keterangan: '' },
      mapping,
      CONTEXT,
      2
    )
    expect(result.data).toBeUndefined()
    expect(result.errors.join(' ')).toContain('tidak dikenal')
  })

  it('melaporkan kategori tidak ada pada dana itu', () => {
    const result = validateRow(
      { Tanggal: '2026-11-05', Dana: 'zakat', Kategori: 'Kategori Asing', Jenis: 'masuk', Nominal: '1000', Keterangan: '' },
      mapping,
      CONTEXT,
      2
    )
    // Dua pesan: kategori tidak ada, dan (karena itu) data tidak lengkap.
    expect(result.errors.join(' ')).toContain('tidak ada pada dana itu')
    expect(result.data).toBeUndefined()
  })

  it('melaporkan kategori dengan arah salah', () => {
    const result = validateRow(
      { Tanggal: '2026-11-05', Dana: 'zakat', Kategori: 'Penyaluran', Jenis: 'masuk', Nominal: '1000', Keterangan: '' },
      mapping,
      CONTEXT,
      2
    )
    expect(result.errors.join(' ')).toContain('tidak ada pada dana itu')
  })

  it('mengumpulkan beberapa galat sekaligus', () => {
    const result = validateRow(
      { Tanggal: 'kemarin', Dana: '', Kategori: '', Jenis: 'x', Nominal: 'abc', Keterangan: '' },
      mapping,
      CONTEXT,
      7
    )
    expect(result.rowNumber).toBe(7)
    expect(result.errors.length).toBeGreaterThanOrEqual(5)
  })

  it('menerima nominal dengan akhiran rb', () => {
    const result = validateRow(
      { Tanggal: '2026-11-05', Dana: 'zakat', Kategori: 'Zakat Masuk', Jenis: 'masuk', Nominal: '50rb', Keterangan: '' },
      mapping,
      CONTEXT,
      2
    )
    expect(result.data?.amount).toBe('50000')
  })

  it('memetakan metode ke nilai yang dikenal, asing menjadi null', () => {
    const withMethod = suggestMapping(['Tanggal', 'Dana', 'Kategori', 'Jenis', 'Nominal', 'Keterangan', 'Metode'])
    const tunai = validateRow(
      { Tanggal: '2026-11-05', Dana: 'zakat', Kategori: 'Zakat Masuk', Jenis: 'masuk', Nominal: '1000', Keterangan: '', Metode: 'tunai' },
      withMethod,
      CONTEXT,
      2
    )
    expect(tunai.data?.method).toBe('cash')

    const asing = validateRow(
      { Tanggal: '2026-11-05', Dana: 'zakat', Kategori: 'Zakat Masuk', Jenis: 'masuk', Nominal: '1000', Keterangan: '', Metode: 'bitcoin' },
      withMethod,
      CONTEXT,
      2
    )
    expect(asing.data?.method).toBeNull()
  })
})

describe('dedupKey', () => {
  it('mengabaikan perbedaan spasi dan huruf besar di keterangan', () => {
    const a = dedupKey({ occurredOn: '2026-11-05', amount: '1000', fundId: 'f', description: 'Infaq  Jumat' })
    const b = dedupKey({ occurredOn: '2026-11-05', amount: '1000', fundId: 'f', description: 'infaq jumat' })
    expect(a).toBe(b)
  })

  it('membedakan nominal atau tanggal', () => {
    const a = dedupKey({ occurredOn: '2026-11-05', amount: '1000', fundId: 'f', description: 'x' })
    const b = dedupKey({ occurredOn: '2026-11-06', amount: '1000', fundId: 'f', description: 'x' })
    expect(a).not.toBe(b)
  })
})

// SSRF: URL Google Sheets hanya boleh docs.google.com dengan pola
// /spreadsheets/d/{id}. Diuji di sini karena normalisasi URL adalah
// fungsi murni yang tidak butuh jaringan.
describe('normalizeGsheetUrl', () => {
  // Import dinamis karena modul server memuat h3; fungsi yang diuji
  // tetap murni.
  it('menerima URL spreadsheet dan menormalkan ke endpoint ekspor', async () => {
    const { normalizeGsheetUrl } = await import('../shared/gsheet-url')
    const url = normalizeGsheetUrl(
      'https://docs.google.com/spreadsheets/d/ABC123/edit#gid=456',
      'docs.google.com'
    )
    expect(url).toContain('/spreadsheets/d/ABC123/export?format=csv')
    expect(url).toContain('gid=456')
  })

  it('menolak host lain (SSRF)', async () => {
    const { normalizeGsheetUrl } = await import('../shared/gsheet-url')
    expect(() => normalizeGsheetUrl('https://evil.example/spreadsheets/d/ABC123', 'docs.google.com'))
      .toThrow(GsheetUrlError)
    expect(() => normalizeGsheetUrl('https://docs.google.com.evil.example/spreadsheets/d/A', 'docs.google.com'))
      .toThrow(GsheetUrlError)
    expect(() => normalizeGsheetUrl('https://googleusercontent.com/spreadsheets/d/A', 'docs.google.com'))
      .toThrow(GsheetUrlError)
  })

  it('menolak http dan pola path yang salah', async () => {
    const { normalizeGsheetUrl } = await import('../shared/gsheet-url')
    expect(() => normalizeGsheetUrl('http://docs.google.com/spreadsheets/d/A', 'docs.google.com')).toThrow(GsheetUrlError)
    expect(() => normalizeGsheetUrl('https://docs.google.com/spreadsheets', 'docs.google.com')).toThrow(GsheetUrlError)
    expect(() => normalizeGsheetUrl('https://docs.google.com/other/path', 'docs.google.com')).toThrow(GsheetUrlError)
  })
})
