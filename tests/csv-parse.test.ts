import { describe, expect, it } from 'vitest'
import { parseCsv, detectDelimiter, rowsToObjects } from '../shared/csv-parse'

describe('detectDelimiter', () => {
  it('memilih titik koma untuk format Excel Indonesia', () => {
    expect(detectDelimiter('tanggal;dana;nominal\n2026-01-01;Zakat;50000')).toBe(';')
  })

  it('memilih koma untuk format internasional', () => {
    expect(detectDelimiter('date,fund,amount\n2026-01-01,Zakat,50000')).toBe(',')
  })

  it('mengabaikan pemisah di dalam sel berkutip', () => {
    // Satu sel berkutip memuat banyak koma; titik koma tetap pemisah.
    expect(detectDelimiter('"a,b,c,d,e";x\ny;z')).toBe(';')
  })
})

describe('parseCsv', () => {
  it('membaca header dan baris', () => {
    const result = parseCsv('tanggal;nominal\n2026-01-01;50000\n2026-01-02;25000')
    expect(result.header).toEqual(['tanggal', 'nominal'])
    expect(result.rows).toEqual([['2026-01-01', '50000'], ['2026-01-02', '25000']])
  })

  it('membuang BOM', () => {
    const result = parseCsv('\uFEFFtanggal;nominal\n2026-01-01;50000')
    expect(result.header[0]).toBe('tanggal')
  })

  it('menangani sel berkutip dengan pemisah di dalamnya', () => {
    const result = parseCsv('keterangan\n"infaq, jumat"')
    expect(result.rows[0]).toEqual(['infaq, jumat'])
  })

  it('menangani kutip ganda di dalam sel', () => {
    const result = parseCsv('keterangan\n"kata ""penting"" di sini"')
    expect(result.rows[0]).toEqual(['kata "penting" di sini'])
  })

  it('menangani baris baru di dalam sel berkutip', () => {
    const result = parseCsv('keterangan\n"baris satu\nbaris dua"')
    expect(result.rows).toHaveLength(1)
    expect(result.rows[0]![0]).toBe('baris satu\nbaris dua')
  })

  it('membuang baris kosong di akhir', () => {
    const result = parseCsv('a;b\n1;2\n\n\n')
    expect(result.rows).toEqual([['1', '2']])
  })

  it('menangani berkas tanpa newline penutup', () => {
    const result = parseCsv('a;b\n1;2')
    expect(result.rows).toEqual([['1', '2']])
  })

  it('menangani CRLF', () => {
    const result = parseCsv('a;b\r\n1;2\r\n')
    expect(result.rows).toEqual([['1', '2']])
  })
})

describe('rowsToObjects', () => {
  it('memetakan nilai ke nama kolom, mengisi yang kosong', () => {
    const parsed = parseCsv('tanggal;nominal;keterangan\n2026-01-01;50000')
    const objects = rowsToObjects(parsed)
    expect(objects[0]).toEqual({ tanggal: '2026-01-01', nominal: '50000', keterangan: '' })
  })
})
