/**
 * Normalisasi URL Google Sheets, dipisah dari route server supaya bisa
 * diuji tanpa h3 dan tanpa jaringan.
 *
 * Pencegahan SSRF (SPEC §8.1): hanya https://docs.google.com dengan pola
 * /spreadsheets/d/{id}. Redirect tidak diikuti di sisi pemanggil, jadi
 * fungsi ini tidak perlu menangani Location.
 */

export class GsheetUrlError extends Error {}

const GSHEET_PATTERN = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)(?:\/.*)?$/
// Google Sheets menaruh gid di fragment (#gid=) pada URL yang disalin
// pengguna, dan di query (?gid=) pada URL lain. Keduanya diterima.
const GSHEET_GID = /[?#&]gid=(\d+)/

/**
 * Mengubah URL yang dilihat pengguna menjadi URL ekspor CSV.
 * Melempar GsheetUrlError (bukan createError) supaya modul ini tetap
 * murni; route server menerjemahkannya ke 422.
 */
export function normalizeGsheetUrl(input: string, allowedHost: string): string {
  let parsed: URL
  try {
    parsed = new URL(input)
  } catch {
    throw new GsheetUrlError('URL tidak sah')
  }

  if (parsed.protocol !== 'https:') {
    throw new GsheetUrlError('URL harus https')
  }
  if (parsed.hostname !== allowedHost) {
    throw new GsheetUrlError(`Hanya ${allowedHost} yang diterima, bukan ${parsed.hostname}`)
  }

  const match = input.match(GSHEET_PATTERN)
  if (!match) {
    throw new GsheetUrlError(
      'URL harus berformat https://docs.google.com/spreadsheets/d/{id}'
    )
  }

  const sheetId = match[1]!
  const gid = input.match(GSHEET_GID)?.[1]
  const base = `https://${allowedHost}/spreadsheets/d/${sheetId}/export?format=csv`
  return gid ? `${base}&gid=${gid}` : base
}
