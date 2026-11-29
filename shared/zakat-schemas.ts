// Skema mustahik dan penyaluran zakat. Dipakai client dan server;
// server adalah otoritas. Aturan bisnis yang butuh membaca tabel lain
// (dana harus zakat, asnaf harus cocok) ditegakkan trigger database,
// bukan di sini; schema hanya memastikan bentuk input.

import { z } from 'zod'

/** Delapan asnaf, sama dengan enum `asnaf` di database. */
export const asnaf = z.enum([
  'fakir',
  'miskin',
  'amil',
  'muallaf',
  'riqab',
  'gharim',
  'fisabilillah',
  'ibnu_sabil'
])

export type Asnaf = z.infer<typeof asnaf>

/** Label Bahasa Indonesia untuk tiap asnaf. */
export const asnafLabels: Record<Asnaf, string> = {
  fakir: 'Fakir',
  miskin: 'Miskin',
  amil: 'Amil',
  muallaf: 'Muallaf',
  riqab: 'Riqab',
  gharim: 'Gharim',
  fisabilillah: 'Fisabilillah',
  ibnu_sabil: 'Ibnu sabil'
}

/**
 * NIK: 16 digit angka. Disimpan terenkripsi, tidak pernah tampil di
 * daftar; hanya lewat tombol "Lihat NIK" yang memanggil RPC terpisah.
 */
export const nik = z.string()
  .trim()
  .regex(/^\d{16}$/, 'NIK harus 16 digit angka')

export const createMustahikSchema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi').max(120),
  asnaf,
  nik: nik.optional(),
  address: z.string().trim().max(300).optional(),
  phone: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(500).optional()
})

export const updateMustahikSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  asnaf: asnaf.optional(),
  // String kosong berarti "hapus NIK", undefined berarti "tidak diubah".
  nik: z.union([nik, z.literal('')]).optional(),
  address: z.string().trim().max(300).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional()
})

export const createDistributionSchema = z.object({
  fundId: z.string().uuid('Dana wajib dipilih'),
  mustahikId: z.string().uuid('Mustahik wajib dipilih'),
  // Jumlah berupa string dari form, divalidasi lewat parseAmount di
  // server karena shared/money.ts memegang satu-satunya parser uang.
  amount: z.string().trim().min(1, 'Nominal wajib diisi'),
  distributedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal: YYYY-MM-DD'),
  notes: z.string().trim().max(500).optional()
})

export type CreateMustahikInput = z.infer<typeof createMustahikSchema>
export type UpdateMustahikInput = z.infer<typeof updateMustahikSchema>
export type CreateDistributionInput = z.infer<typeof createDistributionSchema>
