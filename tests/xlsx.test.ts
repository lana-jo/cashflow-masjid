// Uji pembentuk XLSX: struktur arsip ZIP dan isi XML. Verifikasi bahwa
// berkas benar-benar bisa dibuka dilakukan terpisah dengan alat pembaca
// ZIP/XML sungguhan (lihat CHANGELOG), karena test ini tidak boleh
// bergantung pada Excel.
import { describe, expect, it } from 'vitest'
import { buildXlsx, safeSheetName } from '../shared/xlsx'

/**
 * Membaca daftar nama berkas dari central directory ZIP. Central
 * directory ada di akhir berkas, jadi dicari dari EOCD (signature
 * 0x06054b50) bukan dipindai dari awal.
 */
function zipEntryNames(bytes: Uint8Array): string[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let eocd = -1
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('EOCD tidak ditemukan')

  const count = view.getUint16(eocd + 10, true)
  let offset = view.getUint32(eocd + 16, true)
  const names: string[] = []

  for (let i = 0; i < count; i++) {
    if (view.getUint32(offset, true) !== 0x02014b50) {
      throw new Error(`central directory rusak di entri ${i}`)
    }
    const nameLength = view.getUint16(offset + 28, true)
    const extraLength = view.getUint16(offset + 30, true)
    const commentLength = view.getUint16(offset + 32, true)
    names.push(new TextDecoder().decode(bytes.subarray(offset + 46, offset + 46 + nameLength)))
    offset += 46 + nameLength + extraLength + commentLength
  }

  return names
}

/** Mengambil isi satu entri (mendukung method 0 dan 8). */
async function zipEntry(bytes: Uint8Array, target: string): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 0
  while (offset + 30 <= bytes.length) {
    if (view.getUint32(offset, true) !== 0x04034b50) break
    const method = view.getUint16(offset + 8, true)
    const compressedSize = view.getUint32(offset + 18, true)
    const nameLength = view.getUint16(offset + 26, true)
    const extraLength = view.getUint16(offset + 28, true)
    const name = new TextDecoder().decode(bytes.subarray(offset + 30, offset + 30 + nameLength))
    const dataStart = offset + 30 + nameLength + extraLength
    const data = bytes.subarray(dataStart, dataStart + compressedSize)

    if (name === target) {
      if (method === 0) return new TextDecoder().decode(data)
      const stream = new Blob([data as BlobPart]).stream()
        .pipeThrough(new DecompressionStream('deflate-raw'))
      return await new Response(stream).text()
    }
    offset = dataStart + compressedSize
  }
  throw new Error(`entri ${target} tidak ditemukan`)
}

const SHEET = {
  name: 'Transaksi',
  columns: [
    { header: 'Tanggal', value: (row: { date: string, amount: string, note: string }) => row.date },
    { header: 'Nominal', value: (row: { date: string, amount: string, note: string }) => row.amount, type: 'number' as const },
    { header: 'Keterangan', value: (row: { date: string, amount: string, note: string }) => row.note }
  ],
  rows: [
    { date: '2026-11-05', amount: '50000', note: 'Infaq Jumat' },
    { date: '2026-11-06', amount: '25000', note: 'A & B <test>' }
  ]
}

describe('buildXlsx', () => {
  it('membentuk arsip dengan berkas wajib XLSX', async () => {
    const blob = await buildXlsx([SHEET])
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const names = zipEntryNames(bytes)

    expect(names).toContain('[Content_Types].xml')
    expect(names).toContain('_rels/.rels')
    expect(names).toContain('xl/workbook.xml')
    expect(names).toContain('xl/styles.xml')
    expect(names).toContain('xl/worksheets/sheet1.xml')
    // Signature ZIP lokal di awal berkas.
    expect(new DataView(bytes.buffer).getUint32(0, true)).toBe(0x04034b50)
  })

  it('menulis angka sebagai sel numerik, bukan teks', async () => {
    const blob = await buildXlsx([SHEET])
    const sheet = await zipEntry(new Uint8Array(await blob.arrayBuffer()), 'xl/worksheets/sheet1.xml')

    // 50000 sebagai <v>50000</v> tanpa t="inlineStr".
    expect(sheet).toContain('<v>50000</v>')
    expect(sheet).not.toContain('t="inlineStr"><is><t xml:space="preserve">50000')
  })

  it('meng-escape karakter XML di teks', async () => {
    const blob = await buildXlsx([SHEET])
    const sheet = await zipEntry(new Uint8Array(await blob.arrayBuffer()), 'xl/worksheets/sheet1.xml')

    expect(sheet).toContain('A &amp; B &lt;test&gt;')
    expect(sheet).not.toContain('A & B <test>')
  })

  it('menulis banyak sheet dengan relasi yang cocok', async () => {
    const blob = await buildXlsx([
      { name: 'Ringkasan', columns: [{ header: 'Dana', value: () => 'Zakat' }], rows: [{}] },
      { name: 'Zakat', columns: [{ header: 'Tanggal', value: () => '2026-11-05' }], rows: [{}] }
    ])
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const workbook = await zipEntry(bytes, 'xl/workbook.xml')
    const rels = await zipEntry(bytes, 'xl/_rels/workbook.xml.rels')

    expect(workbook).toContain('name="Ringkasan"')
    expect(workbook).toContain('name="Zakat"')
    expect(rels).toContain('worksheets/sheet1.xml')
    expect(rels).toContain('worksheets/sheet2.xml')
    expect(rels).toContain('styles.xml')
    expect(zipEntryNames(bytes)).toContain('xl/worksheets/sheet2.xml')
  })

  it('menolak tanpa sheet', async () => {
    await expect(buildXlsx([])).rejects.toThrow('minimal satu sheet')
  })
})

describe('safeSheetName', () => {
  it('membuang karakter terlarang dan memotong 31 karakter', () => {
    expect(safeSheetName('Dana/Wakaf[2026]', 'Fallback')).toBe('Dana Wakaf 2026')
    expect(safeSheetName('x'.repeat(40), 'Fallback')).toHaveLength(31)
  })

  it('memakai nama cadangan bila hasil kosong', () => {
    expect(safeSheetName('///', 'Sheet1')).toBe('Sheet1')
    expect(safeSheetName('   ', 'Sheet1')).toBe('Sheet1')
  })
})
