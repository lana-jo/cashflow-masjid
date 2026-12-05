/**
 * Pembentuk XLSX minimal tanpa pustaka. XLSX adalah arsip ZIP berisi
 * beberapa berkas XML; generator ini menulis bentuk paling kecil yang
 * dibuka Excel, LibreOffice, dan Numbers.
 *
 * Alasan tidak memakai SheetJS: aturan §3.4.4 melarang menambah
 * dependensi yang membengkakkan bundle tanpa alasan tertulis, dan
 * kebutuhan di sini hanya "satu sheet berisi baris dan angka", bukan
 * pembaca formula. Berkas ini murni (tanpa IO) supaya bisa diuji.
 *
 * Kompresi: deflate-raw lewat CompressionStream bila tersedia (semua
 * browser modern); tanpa itu jatuh ke STORE (tanpa kompresi), yang tetap
 * sah sebagai ZIP.
 */

export interface XlsxColumn<Row> {
  header: string
  /**
   * Ditulis sebagai method, bukan properti fungsi: parameter method
   * bersifat bivarian, sehingga sheet dengan tipe baris berbeda bisa
   * dikumpulkan dalam satu berkas tanpa cast.
   */
  value(row: Row): string | number | bigint | null | undefined
  /** 'number' menulis sel sebagai angka sehingga bisa dijumlahkan Excel. */
  type?: 'text' | 'number'
}

export interface XlsxSheet<Row> {
  name: string
  columns: XlsxColumn<Row>[]
  rows: Row[]
}

/** Gaya sel: 0 = bawaan, 1 = header tebal, 2 = angka ribuan. */
const STYLE_DEFAULT = 0
const STYLE_HEADER = 1
const STYLE_NUMBER = 2

// ---------------------------------------------------------------- XML

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    // Karakter kendali tidak sah di XML 1.0; dibuang, bukan di-escape.
    // Ditulis per kode karakter, bukan regex rentang kendali, supaya
    // aturan lint no-control-regex tidak perlu dilonggarkan.
    .split('')
    .filter((char) => {
      const code = char.charCodeAt(0)
      return code > 0x1f || code === 0x09 || code === 0x0a || code === 0x0d
    })
    .join('')
}

/** Nama kolom Excel dari indeks 0 -> A, 25 -> Z, 26 -> AA. */
function columnLetter(index: number): string {
  let result = ''
  let n = index
  while (n >= 0) {
    result = String.fromCharCode(65 + (n % 26)) + result
    n = Math.floor(n / 26) - 1
  }
  return result
}

function cellXml(
  ref: string,
  value: string | number | bigint | null | undefined,
  type: 'text' | 'number',
  style: number
): string {
  if (value === null || value === undefined || value === '') {
    return `<c r="${ref}" s="${style}"/>`
  }

  if (type === 'number') {
    const numeric = typeof value === 'bigint' ? value.toString() : String(value)
    if (!/^-?\d+(\.\d+)?$/.test(numeric)) {
      // Nilai bukan angka: tulis sebagai teks, jangan menulis sel angka
      // yang rusak (Excel akan menolak seluruh berkas bila <v> tidak
      // numerik).
      return `<c r="${ref}" s="${style}" t="inlineStr"><is><t>${escapeXml(numeric)}</t></is></c>`
    }
    return `<c r="${ref}" s="${style}"><v>${numeric}</v></c>`
  }

  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(value))}</t></is></c>`
}

function sheetXml<Row>(sheet: XlsxSheet<Row>): string {
  const headerCells = sheet.columns
    .map((column, index) => cellXml(`${columnLetter(index)}1`, column.header, 'text', STYLE_HEADER))
    .join('')

  const bodyRows = sheet.rows
    .map((row, rowIndex) => {
      const rowNumber = rowIndex + 2
      const cells = sheet.columns
        .map((column, columnIndex) => {
          const type = column.type ?? 'text'
          const style = type === 'number' ? STYLE_NUMBER : STYLE_DEFAULT
          return cellXml(`${columnLetter(columnIndex)}${rowNumber}`, column.value(row), type, style)
        })
        .join('')
      return `<row r="${rowNumber}">${cells}</row>`
    })
    .join('')

  // Lebar kolom: 18 karakter cukup untuk tanggal dan nominal rupiah.
  const cols = sheet.columns
    .map((_, index) => `<col min="${index + 1}" max="${index + 1}" width="18" customWidth="1"/>`)
    .join('')

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<cols>${cols}</cols>
<sheetData><row r="1">${headerCells}</row>${bodyRows}</sheetData>
</worksheet>`
}

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2">
<font><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><name val="Calibri"/></font>
</fonts>
<fills count="2">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
</fills>
<borders count="1"><border/></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
</cellXfs>
</styleSheet>`

/** Nama sheet: maksimum 31 karakter, tanpa karakter terlarang Excel. */
export function safeSheetName(name: string, fallback: string): string {
  const cleaned = name.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31)
  return cleaned.length > 0 ? cleaned : fallback
}

function contentTypesXml(sheetCount: number): string {
  const sheets = Array.from({ length: sheetCount }, (_, index) =>
    `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  ).join('')

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${sheets}
</Types>`
}

function rootRelsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
}

function workbookRelsXml(sheetCount: number): string {
  const sheets = Array.from({ length: sheetCount }, (_, index) =>
    `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`
  ).join('')
  const stylesRel = `<Relationship Id="rId${sheetCount + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${sheets}${stylesRel}
</Relationships>`
}

function workbookXml(sheetNames: string[]): string {
  const sheets = sheetNames
    .map((name, index) => `<sheet name="${escapeXml(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`)
    .join('')

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${sheets}</sheets>
</workbook>`
}

// ---------------------------------------------------------------- ZIP

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc = (CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8)) >>> 0
  }
  return (crc ^ 0xffffffff) >>> 0
}

async function deflateRaw(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null
  try {
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  } catch {
    return null
  }
}

interface ZipEntry {
  name: string
  data: Uint8Array
  compressed: Uint8Array
  method: 0 | 8
  crc: number
}

async function buildZip(files: Array<{ name: string, content: string }>): Promise<Blob> {
  const encoder = new TextEncoder()
  const entries: ZipEntry[] = []

  for (const file of files) {
    const data = encoder.encode(file.content)
    const compressed = await deflateRaw(data)
    entries.push({
      name: file.name,
      data,
      compressed: compressed ?? data,
      method: compressed ? 8 : 0,
      crc: crc32(data)
    })
  }

  const localParts: Uint8Array[] = []
  const centralParts: Uint8Array[] = []
  let offset = 0

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name)
    const local = new Uint8Array(30 + nameBytes.length)
    const localView = new DataView(local.buffer)
    localView.setUint32(0, 0x04034b50, true)
    localView.setUint16(4, 20, true)
    // Bit 11: nama berkas UTF-8.
    localView.setUint16(6, 0x0800, true)
    localView.setUint16(8, entry.method, true)
    // Waktu/tanggal: nol, berkas tidak bergantung jam mesin.
    localView.setUint16(10, 0, true)
    localView.setUint16(12, 0x0021, true)
    localView.setUint32(14, entry.crc, true)
    localView.setUint32(18, entry.compressed.length, true)
    localView.setUint32(22, entry.data.length, true)
    localView.setUint16(26, nameBytes.length, true)
    localView.setUint16(28, 0, true)
    local.set(nameBytes, 30)
    localParts.push(local, entry.compressed)

    const central = new Uint8Array(46 + nameBytes.length)
    const centralView = new DataView(central.buffer)
    centralView.setUint32(0, 0x02014b50, true)
    centralView.setUint16(4, 20, true)
    centralView.setUint16(6, 20, true)
    centralView.setUint16(8, 0x0800, true)
    centralView.setUint16(10, entry.method, true)
    centralView.setUint16(12, 0, true)
    centralView.setUint16(14, 0x0021, true)
    centralView.setUint32(16, entry.crc, true)
    centralView.setUint32(20, entry.compressed.length, true)
    centralView.setUint32(24, entry.data.length, true)
    centralView.setUint16(28, nameBytes.length, true)
    centralView.setUint16(30, 0, true)
    centralView.setUint16(32, 0, true)
    centralView.setUint16(34, 0, true)
    centralView.setUint16(36, 0, true)
    centralView.setUint32(38, 0, true)
    centralView.setUint32(42, offset, true)
    central.set(nameBytes, 46)
    centralParts.push(central)

    offset += local.length + entry.compressed.length
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0)
  const end = new Uint8Array(22)
  const endView = new DataView(end.buffer)
  endView.setUint32(0, 0x06054b50, true)
  endView.setUint16(8, entries.length, true)
  endView.setUint16(10, entries.length, true)
  endView.setUint32(12, centralSize, true)
  endView.setUint32(16, offset, true)

  return new Blob([...localParts, ...centralParts, end] as BlobPart[], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  })
}

/**
 * Membentuk berkas XLSX dari satu atau beberapa sheet.
 * Mengembalikan Blob siap diunduh di browser.
 */
export async function buildXlsx(sheets: ReadonlyArray<XlsxSheet<unknown>>): Promise<Blob> {
  if (sheets.length === 0) throw new Error('XLSX butuh minimal satu sheet')

  const names = sheets.map((sheet, index) => safeSheetName(sheet.name, `Sheet${index + 1}`))
  const files = [
    { name: '[Content_Types].xml', content: contentTypesXml(sheets.length) },
    { name: '_rels/.rels', content: rootRelsXml() },
    { name: 'xl/workbook.xml', content: workbookXml(names) },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml(sheets.length) },
    { name: 'xl/styles.xml', content: STYLES_XML },
    ...sheets.map((sheet, index) => ({
      name: `xl/worksheets/sheet${index + 1}.xml`,
      content: sheetXml(sheet)
    }))
  ]

  return buildZip(files)
}
