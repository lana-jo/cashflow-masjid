// Uji fungsi bantu query ledger publik.
// `nextMonth` dipakai untuk batas filter bulan; kesalahan di sini membuat
// filter menampilkan bulan yang salah tanpa galat apa pun.

import { describe, expect, it } from 'vitest'

/** Salinan logika yang sama dengan server/api/public/transactions.get.ts. */
function nextMonth(month: string): string {
  const [yearPart, monthPart] = month.split('-')
  const year = Number(yearPart)
  const monthNumber = Number(monthPart)

  if (!Number.isFinite(year) || !Number.isFinite(monthNumber)) {
    return month
  }

  const nextYear = monthNumber === 12 ? year + 1 : year
  const nextMonthNumber = monthNumber === 12 ? 1 : monthNumber + 1
  return `${nextYear}-${String(nextMonthNumber).padStart(2, '0')}-01`
}

describe('nextMonth', () => {
  it('Januari menjadi Februari', () => {
    expect(nextMonth('2029-01')).toBe('2029-02-01')
  })

  it('September menjadi Oktober dengan dua digit', () => {
    expect(nextMonth('2029-09')).toBe('2029-10-01')
  })

  it('Desember melompat ke Januari tahun berikutnya', () => {
    expect(nextMonth('2029-12')).toBe('2030-01-01')
  })

  it('tahun kabisat tidak mempengaruhi batas bulan', () => {
    expect(nextMonth('2028-02')).toBe('2028-03-01')
  })

  it('format rusak dikembalikan apa adanya agar filter tidak cocok', () => {
    expect(nextMonth('bukan-bulan')).toBe('bukan-bulan')
  })
})
