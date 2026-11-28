// Kontrak bulan: year_month di database adalah `date` berisi tanggal pertama
// bulan (mis. "2026-11-01"), sementara route dan query memakai "YYYY-MM"
// (mis. "2026-11"). Satu tempat parsing dan pelabelan supaya bentuknya
// tidak bercabang dua.

const YEAR_MONTH_REGEX = /^\d{4}-\d{2}$/
const FULL_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

/**
 * Menerima "YYYY-MM" atau "YYYY-MM-DD" (tanggal pertama bulan) dan
 * mengembalikan Date UTC tengah malam, atau null bila tidak sah.
 * Tidak melempar: pemanggil memutuskan sendiri cara menampilkan kegagalan.
 */
export function parseYearMonth(input: string): Date | null {
  const value = input.trim()
  const datePart = YEAR_MONTH_REGEX.test(value) ? value : FULL_DATE_REGEX.test(value) ? value.slice(0, 7) : null
  if (!datePart) return null
  const date = new Date(`${datePart}-01T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Label bulan dalam bahasa yang diminta, mis. "November 2026". */
export function formatYearMonth(input: string, locale: string): string {
  return label(input, locale, 'long')
}

/** Label bulan pendek untuk sumbu grafik, mis. "Nov" atau "Nov 2026". */
export function formatYearMonthShort(input: string, locale: string, withYear = false): string {
  return label(input, locale, 'short', withYear)
}

function label(input: string, locale: string, monthStyle: 'long' | 'short', withYear = true): string {
  const date = parseYearMonth(input)
  if (!date) return input
  return new Intl.DateTimeFormat(locale, {
    month: monthStyle,
    ...(withYear ? { year: 'numeric' as const } : {}),
    timeZone: 'UTC'
  }).format(date)
}
