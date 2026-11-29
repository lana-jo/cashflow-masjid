/**
 * Parser CSV murni (RFC 4180). Dipakai impor berkas, dan dipisah dari IO
 * supaya bisa diuji tanpa berkas maupun jaringan.
 *
 * Yang dijaga:
 * - BOM UTF-8 di awal dibuang (Excel lokal menambahkannya).
 * - Pemisah dideteksi dari baris pertama: `;` atau `,`, mana yang lebih
 *   banyak di luar kutip. Excel Indonesia memakai `;`.
 * - Kutip ganda di dalam sel ditulis dua kali.
 * - Baris baru di dalam sel yang dikutip tetap bagian sel.
 */

export interface ParsedCsv {
  delimiter: ';' | ','
  header: string[]
  rows: string[][]
}

/** Membuang BOM dan menormalkan baris baru CRLF ke LF. */
function normalize(input: string): string {
  return input.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n').replaceAll('\r', '\n')
}

/** Menghitung pemisah di luar kutip pada baris pertama yang tidak kosong. */
export function detectDelimiter(input: string): ';' | ',' {
  const normalized = normalize(input)
  let inQuotes = false
  let semicolons = 0
  let commas = 0

  for (const char of normalized) {
    if (char === '"') {
      inQuotes = !inQuotes
      continue
    }
    if (inQuotes) continue
    if (char === '\n' && (semicolons + commas) > 0) break
    if (char === ';') semicolons += 1
    if (char === ',') commas += 1
  }

  return semicolons >= commas ? ';' : ','
}

/**
 * Memecah teks CSV menjadi baris dan sel. Tidak memvalidasi isi: itu
 * tugas pemanggil dengan skema zod dan pesan per baris.
 */
export function parseCsv(input: string, delimiter?: ';' | ','): ParsedCsv {
  const sep = delimiter ?? detectDelimiter(input)
  const text = normalize(input)

  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const char = text[i]

    if (inQuotes) {
      if (char === '"') {
        // Kutip ganda: kutip literal, bukan penutup.
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cell += char
      }
      continue
    }

    if (char === '"' && cell.length === 0) {
      inQuotes = true
      continue
    }

    if (char === sep) {
      row.push(cell)
      cell = ''
      continue
    }

    if (char === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      continue
    }

    cell += char
  }

  // Baris terakhir tanpa newline penutup.
  if (cell.length > 0 || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }

  // Buang baris kosong di akhir berkas (banyak eksportir menambahkannya).
  while (rows.length > 0) {
    const last = rows[rows.length - 1]!
    if (last.length === 1 && last[0]!.trim() === '') rows.pop()
    else break
  }

  const header = rows.shift() ?? []
  return {
    delimiter: sep,
    header: header.map((value) => value.trim()),
    rows
  }
}

/** Memetakan baris data ke objek berdasarkan nama kolom di header. */
export function rowsToObjects(parsed: ParsedCsv): Array<Record<string, string>> {
  return parsed.rows.map((row) => {
    const record: Record<string, string> = {}
    parsed.header.forEach((name, index) => {
      record[name] = (row[index] ?? '').trim()
    })
    return record
  })
}
