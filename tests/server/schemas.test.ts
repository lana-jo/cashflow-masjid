// Uji skema mutasi admin.
// Yang diuji adalah kontrak form: nominal diubah ke bigint lewat kontrak
// uang yang sama, tanggal berformat benar, transfer tidak boleh ke dana
// yang sama, dan deskripsi wajib untuk expense/opening.

import { describe, expect, it } from 'vitest'
import {
  createTransactionSchema,
  transferSchema,
  updateTransactionSchema
} from '../../shared/schemas'

const validBase = {
  fundId: '00000000-0000-4000-8000-0000000000f1',
  categoryId: '00000000-0000-4000-8000-0000000000c1',
  type: 'income' as const,
  amount: '50000',
  occurredOn: '2029-01-10',
  description: 'Infaq Jumat'
}

describe('createTransactionSchema: nominal', () => {
  it('menerima 50rb dan mengubahnya menjadi 50000n', () => {
    const result = createTransactionSchema.parse({ ...validBase, amount: '50rb' })
    expect(result.amount).toBe(50000n)
  })

  it('menerima 50.000', () => {
    const result = createTransactionSchema.parse({ ...validBase, amount: '50.000' })
    expect(result.amount).toBe(50000n)
  })

  it('menerima 1jt sebagai 1000000n', () => {
    const result = createTransactionSchema.parse({ ...validBase, amount: '1jt' })
    expect(result.amount).toBe(1000000n)
  })

  it('menolak nominal nol', () => {
    const result = createTransactionSchema.safeParse({ ...validBase, amount: '0' })
    expect(result.success).toBe(false)
  })

  it('menolak nominal negatif', () => {
    const result = createTransactionSchema.safeParse({ ...validBase, amount: '-50000' })
    expect(result.success).toBe(false)
  })

  it('menolak teks yang bukan nominal', () => {
    const result = createTransactionSchema.safeParse({ ...validBase, amount: 'lima puluh' })
    expect(result.success).toBe(false)
  })
})

describe('createTransactionSchema: deskripsi', () => {
  it('expense tanpa deskripsi ditolak', () => {
    const result = createTransactionSchema.safeParse({
      ...validBase,
      type: 'expense',
      description: ''
    })
    expect(result.success).toBe(false)
  })

  it('opening tanpa deskripsi ditolak', () => {
    const result = createTransactionSchema.safeParse({
      ...validBase,
      type: 'opening',
      description: ''
    })
    expect(result.success).toBe(false)
  })

  it('income tanpa deskripsi diterima', () => {
    const result = createTransactionSchema.parse({
      ...validBase,
      type: 'income',
      description: ''
    })
    expect(result.type).toBe('income')
  })
})

describe('createTransactionSchema: tanggal dan status', () => {
  it('menolak tanggal yang bukan YYYY-MM-DD', () => {
    const result = createTransactionSchema.safeParse({
      ...validBase,
      occurredOn: '10/01/2029'
    })
    expect(result.success).toBe(false)
  })

  it('status default draft', () => {
    const result = createTransactionSchema.parse(validBase)
    expect(result.status).toBe('draft')
  })

  it('menolak tipe transfer karena punya route sendiri', () => {
    const result = createTransactionSchema.safeParse({ ...validBase, type: 'transfer_in' })
    expect(result.success).toBe(false)
  })
})

describe('transferSchema', () => {
  const validTransfer = {
    fromFundId: '00000000-0000-4000-8000-0000000000a1',
    toFundId: '00000000-0000-4000-8000-0000000000a2',
    amount: '100rb',
    occurredOn: '2029-01-15',
    description: 'Pindah kas ke dana pembangunan'
  }

  it('menerima transfer yang sah dan mengubah nominal', () => {
    const result = transferSchema.parse(validTransfer)
    expect(result.amount).toBe(100000n)
  })

  it('menolak transfer ke dana yang sama', () => {
    const result = transferSchema.safeParse({
      ...validTransfer,
      toFundId: validTransfer.fromFundId
    })
    expect(result.success).toBe(false)
  })

  it('menolak tanpa keterangan', () => {
    const result = transferSchema.safeParse({ ...validTransfer, description: '' })
    expect(result.success).toBe(false)
  })
})

describe('updateTransactionSchema', () => {
  it('menerima perubahan sebagian', () => {
    const result = updateTransactionSchema.parse({ amount: '75rb' })
    expect(result.amount).toBe(75000n)
  })

  it('menerima noReceiptReason untuk B7', () => {
    const result = updateTransactionSchema.parse({
      noReceiptReason: 'Nota hilang, dikonfirmasi bendahara'
    })
    expect(result.noReceiptReason).toBe('Nota hilang, dikonfirmasi bendahara')
  })

  it('menolak nominal tidak sah', () => {
    const result = updateTransactionSchema.safeParse({ amount: 'x' })
    expect(result.success).toBe(false)
  })
})
