// Skema zod untuk mutasi admin. Satu tempat, dipakai client dan server;
// server adalah otoritas (IMPLEMENTATION §5).
//
// Nominal TIDAK diparse di sini: satu-satunya tempat parse uang adalah
// shared/money.ts. Skema hanya memvalidasi bentuk string, lalu memanggil
// parseAmount, sehingga aturan "50rb" dan "50.000" tidak bercabang dua.

import { z } from 'zod'
import { parseAmount } from './money'

/** Tipe transaksi yang bisa dibuat lewat form. Transfer punya route sendiri. */
export const transactionType = z.enum(['income', 'expense', 'opening'])

export const transactionMethod = z.enum(['cash', 'transfer', 'qris', 'other'])

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus format YYYY-MM-DD')

/** String nominal dari form, diubah ke bigint lewat kontrak uang yang sama. */
export const amountInput = z.string()
  .min(1, 'Nominal wajib diisi')
  .transform((value, ctx): bigint => {
    const amount = parseAmount(value)
    if (amount === null) {
      ctx.addIssue({ code: 'custom', message: 'Nominal tidak sah. Contoh: 50000, 50.000, atau 50rb' })
      return z.NEVER
    }
    return amount
  })

export const createTransactionSchema = z.object({
  fundId: z.string().uuid(),
  categoryId: z.string().uuid(),
  type: transactionType,
  amount: amountInput,
  occurredOn: isoDate,
  description: z.string().trim().max(500).default(''),
  donorName: z.string().trim().max(200).optional(),
  method: transactionMethod.optional(),
  referenceNo: z.string().trim().max(100).optional(),
  status: z.enum(['draft', 'published']).default('draft')
}).superRefine((value, ctx) => {
  // Aturan yang sama ditegakkan database; diperiksa di sini supaya galatnya
  // muncul di form, bukan sebagai 500 dari Postgres.
  if ((value.type === 'expense' || value.type === 'opening') && value.description.length === 0) {
    ctx.addIssue({
      code: 'custom',
      path: ['description'],
      message: 'Deskripsi wajib untuk pengeluaran dan saldo awal'
    })
  }
})

export const updateTransactionSchema = z.object({
  amount: amountInput.optional(),
  description: z.string().trim().max(500).optional(),
  donorName: z.string().trim().max(200).nullable().optional(),
  method: transactionMethod.nullable().optional(),
  referenceNo: z.string().trim().max(100).nullable().optional(),
  occurredOn: isoDate.optional(),
  status: z.enum(['draft', 'published']).optional(),
  noReceiptReason: z.string().trim().max(300).nullable().optional()
})

export const transferSchema = z.object({
  fromFundId: z.string().uuid(),
  toFundId: z.string().uuid(),
  amount: amountInput,
  occurredOn: isoDate,
  description: z.string().trim().min(1, 'Keterangan wajib diisi').max(500)
}).superRefine((value, ctx) => {
  if (value.fromFundId === value.toFundId) {
    ctx.addIssue({
      code: 'custom',
      path: ['toFundId'],
      message: 'Dana asal dan dana tujuan tidak boleh sama'
    })
  }
})

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>
export type TransferInput = z.infer<typeof transferSchema>
