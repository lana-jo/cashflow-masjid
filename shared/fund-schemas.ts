// Skema dana dan kategori. Sama seperti schemas.ts: dipakai client dan
// server, server adalah otoritas.

import { z } from 'zod'

/** Slug: huruf kecil, angka, tanda hubung tunggal. Dipakai di URL publik. */
export const fundCode = z.string()
  .min(2, 'Kode minimal 2 karakter')
  .max(40, 'Kode maksimal 40 karakter')
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Kode hanya huruf kecil, angka, dan tanda hubung')

export const fundKind = z.enum(['zakat', 'wakaf', 'infaq', 'umum', 'pembangunan', 'lainnya'])

export const createFundSchema = z.object({
  code: fundCode,
  name: z.string().trim().min(1, 'Nama wajib diisi').max(80),
  nameEn: z.string().trim().max(80).optional(),
  kind: fundKind,
  description: z.string().trim().max(500).optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0)
})

export const updateFundSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  nameEn: z.string().trim().max(80).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional()
})

export const createCategorySchema = z.object({
  fundId: z.string().uuid(),
  direction: z.enum(['income', 'expense']),
  name: z.string().trim().min(1, 'Nama wajib diisi').max(80),
  nameEn: z.string().trim().max(80).optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0)
})

export const updateCategorySchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  nameEn: z.string().trim().max(80).nullable().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional()
})

export const updateSettingsSchema = z.object({
  name: z.string().trim().max(120).optional(),
  nameEn: z.string().trim().max(120).nullable().optional(),
  address: z.string().trim().max(300).optional(),
  contactPhone: z.string().trim().max(40).nullable().optional(),
  contactEmail: z.string().trim().email('Email tidak sah').max(120).nullable().optional(),
  dkmChairName: z.string().trim().max(120).nullable().optional(),
  localeDefault: z.enum(['id', 'en']).optional(),
  signatureEnabled: z.boolean().optional(),
  ledgerStartOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional()
})

export const createBankAccountSchema = z.object({
  bankName: z.string().trim().min(1, 'Nama bank wajib diisi').max(80),
  accountNumber: z.string().trim().min(1, 'Nomor rekening wajib diisi').max(40),
  accountHolder: z.string().trim().min(1, 'Atas nama wajib diisi').max(120),
  label: z.string().trim().max(80).optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0)
})

export type CreateFundInput = z.infer<typeof createFundSchema>
export type UpdateFundInput = z.infer<typeof updateFundSchema>
export type CreateCategoryInput = z.infer<typeof createCategorySchema>
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>
