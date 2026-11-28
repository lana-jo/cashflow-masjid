// Uji skema dana, kategori, dan pengaturan.
// Yang diuji adalah kontrak form: kode dana harus slug yang aman untuk URL,
// jenis dana terbatas pada enum, dan pengaturan menolak email tidak sah.

import { describe, expect, it } from 'vitest'
import {
  createCategorySchema,
  createFundSchema,
  updateFundSchema,
  updateSettingsSchema
} from '../../shared/fund-schemas'

describe('createFundSchema: kode', () => {
  const base = { name: 'Kas Umum', kind: 'umum' as const }

  it('menerima slug sederhana', () => {
    expect(createFundSchema.parse({ ...base, code: 'kas-umum' }).code).toBe('kas-umum')
  })

  it('menerima kode tanpa tanda hubung', () => {
    expect(createFundSchema.parse({ ...base, code: 'infaq' }).code).toBe('infaq')
  })

  it('menolak huruf besar', () => {
    expect(createFundSchema.safeParse({ ...base, code: 'Kas-Umum' }).success).toBe(false)
  })

  it('menolak spasi', () => {
    expect(createFundSchema.safeParse({ ...base, code: 'kas umum' }).success).toBe(false)
  })

  it('menolak tanda hubung ganda', () => {
    expect(createFundSchema.safeParse({ ...base, code: 'kas--umum' }).success).toBe(false)
  })

  it('menolak tanda hubung di awal', () => {
    expect(createFundSchema.safeParse({ ...base, code: '-kas' }).success).toBe(false)
  })

  it('menolak kode satu karakter', () => {
    expect(createFundSchema.safeParse({ ...base, code: 'k' }).success).toBe(false)
  })

  it('menolak kode lebih dari 40 karakter', () => {
    const long = 'a'.repeat(41)
    expect(createFundSchema.safeParse({ ...base, code: long }).success).toBe(false)
  })
})

describe('createFundSchema: jenis', () => {
  it('menerima enam jenis dana yang sah', () => {
    for (const kind of ['zakat', 'wakaf', 'infaq', 'umum', 'pembangunan', 'lainnya'] as const) {
      const result = createFundSchema.safeParse({ code: 'dana-x', name: 'X', kind })
      expect(result.success, kind).toBe(true)
    }
  })

  it('menolak jenis di luar enum', () => {
    const result = createFundSchema.safeParse({ code: 'dana-x', name: 'X', kind: 'investasi' })
    expect(result.success).toBe(false)
  })

  it('menolak nama kosong', () => {
    expect(createFundSchema.safeParse({ code: 'dana-x', name: '  ', kind: 'umum' }).success).toBe(false)
  })
})

describe('updateFundSchema', () => {
  it('menerima perubahan nama saja', () => {
    expect(updateFundSchema.parse({ name: 'Nama Baru' }).name).toBe('Nama Baru')
  })

  it('menerima penonaktifan', () => {
    expect(updateFundSchema.parse({ isActive: false }).isActive).toBe(false)
  })

  it('menolak nama kosong', () => {
    expect(updateFundSchema.safeParse({ name: '' }).success).toBe(false)
  })
})

describe('createCategorySchema', () => {
  const base = {
    fundId: '00000000-0000-4000-8000-0000000000f1',
    direction: 'income' as const,
    name: 'Infaq Jumat'
  }

  it('menerima kategori masuk', () => {
    expect(createCategorySchema.parse(base).direction).toBe('income')
  })

  it('menerima kategori keluar', () => {
    expect(createCategorySchema.parse({ ...base, direction: 'expense' }).direction).toBe('expense')
  })

  it('menolak arah selain income/expense', () => {
    expect(createCategorySchema.safeParse({ ...base, direction: 'transfer' }).success).toBe(false)
  })

  it('menolak fundId bukan uuid', () => {
    expect(createCategorySchema.safeParse({ ...base, fundId: 'abc' }).success).toBe(false)
  })
})

describe('updateSettingsSchema', () => {
  it('menerima email sah', () => {
    expect(updateSettingsSchema.parse({ contactEmail: 'dkm@masjid.test' }).contactEmail)
      .toBe('dkm@masjid.test')
  })

  it('menolak email tidak sah', () => {
    expect(updateSettingsSchema.safeParse({ contactEmail: 'bukan-email' }).success).toBe(false)
  })

  it('menerima null untuk mengosongkan email', () => {
    expect(updateSettingsSchema.parse({ contactEmail: null }).contactEmail).toBeNull()
  })

  it('menolak tanggal mulai yang bukan YYYY-MM-DD', () => {
    expect(updateSettingsSchema.safeParse({ ledgerStartOn: '01/01/2029' }).success).toBe(false)
  })

  it('menerima bahasa bawaan id dan en', () => {
    expect(updateSettingsSchema.parse({ localeDefault: 'en' }).localeDefault).toBe('en')
    expect(updateSettingsSchema.safeParse({ localeDefault: 'fr' }).success).toBe(false)
  })
})
