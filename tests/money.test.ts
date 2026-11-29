import { describe, expect, it } from 'vitest'
import { formatIDR, parseAmount } from '../shared/money'

describe('parseAmount', () => {
  it('menerima angka polos', () => {
    expect(parseAmount('50000')).toBe(50_000n)
    expect(parseAmount('0')).toBeNull()
  })

  it('menerima pemisah ribuan titik dan koma', () => {
    expect(parseAmount('50.000')).toBe(50_000n)
    expect(parseAmount('50,000')).toBe(50_000n)
    expect(parseAmount('1.250.000')).toBe(1_250_000n)
  })

  it('menerima sufiks rb, ribu, k, jt, juta', () => {
    expect(parseAmount('50rb')).toBe(50_000n)
    expect(parseAmount('50 ribu')).toBe(50_000n)
    expect(parseAmount('50k')).toBe(50_000n)
    expect(parseAmount('2jt')).toBe(2_000_000n)
    expect(parseAmount('1juta')).toBe(1_000_000n)
  })

  it('menolak desimal, karena rupiah tidak memakai sen', () => {
    expect(parseAmount('1,5jt')).toBeNull()
    expect(parseAmount('1.5jt')).toBeNull()
  })

  it('menolak pemisah yang tidak berpola ribuan', () => {
    expect(parseAmount('50.00')).toBeNull()
    expect(parseAmount('5000.000')).toBeNull()
  })

  it('menolak teks, nilai negatif, dan nol', () => {
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('-5000')).toBeNull()
    expect(parseAmount('0')).toBeNull()
  })

  it('menolak nilai di atas batas tampilan', () => {
    expect(parseAmount('9999999999999')).toBeNull()
  })

  it('mengembalikan bigint, bukan number', () => {
    expect(typeof parseAmount('50000')).toBe('bigint')
  })
})

describe('formatIDR', () => {
  it('memakai format rupiah tanpa desimal', () => {
    expect(formatIDR(50_000n, 'id')).toContain('50.000')
    expect(formatIDR(50_000n, 'en')).toContain('50,000')
  })

  it('tidak menampilkan pecahan', () => {
    expect(formatIDR(1_250_000n, 'id')).not.toContain(',00')
  })

  it('melempar galat di luar rentang aman, bukan kehilangan presisi diam-diam', () => {
    expect(() => formatIDR(9_007_199_254_740_993n, 'id')).toThrow(RangeError)
  })

  it('nilai negatif memakai minus tipografis, bukan hyphen ASCII', () => {
    // Saldo dana boleh negatif (penyaluran melebihi dana masuk); B6
    // melarang amount negatif, bukan saldo. Tandanya harus sama dengan
    // daftar transaksi: U+2212, bukan U+002D.
    const result = formatIDR(-250_000n, 'id')
    expect(result.startsWith('−')).toBe(true)
    expect(result.startsWith('-')).toBe(false)
    expect(result).toContain('250.000')
  })
})
