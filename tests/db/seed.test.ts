// Uji seed.sql: idempoten, kategori sistem dibuat trigger, RLS tetap berlaku.
import { describe, it, expect, beforeAll } from 'vitest'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createTestDatabase, asUser, type TestDatabase } from './harness'

const SEED_PATH = join(__dirname, '../../supabase/seed.sql')

describe('seed.sql', () => {
  let harness: TestDatabase

  beforeAll(async () => {
    harness = await createTestDatabase()
  })

  async function runSeed(): Promise<void> {
    const sql = await readFile(SEED_PATH, 'utf8')
    await harness.db.exec(sql)
  }

  it('membuat 4 dana dan kategorinya, aman dijalankan dua kali', async () => {
    await runSeed()
    // Jalankan kedua: idempoten, tidak boleh error atau menduplikasi.
    await runSeed()

    const funds = await harness.db.query<{ code: string, kind: string }>(
      `select code, kind from funds order by code`
    )
    expect(funds.rows).toHaveLength(4)
    expect(funds.rows.map((r) => r.code)).toEqual([
      'infaq-jumat',
      'operasional',
      'pembangunan',
      'zakat-maal'
    ])

    const cats = await harness.db.query<{
      code: string, direction: string, name: string, system_key: string | null
    }>(
      `select f.code, c.direction, c.name, c.system_key
       from categories c join funds f on f.id = c.fund_id
       order by f.code, c.direction, c.name`
    )
    const byCode = (code: string) => cats.rows.filter((r) => r.code === code)

    // Kategori biasa dari seed, muncul tepat sekali meski seed dijalankan 2x.
    expect(byCode('infaq-jumat').filter((r) => r.name === 'Jumat 1')).toHaveLength(1)
    expect(byCode('operasional').filter((r) => r.name === 'Listrik')).toHaveLength(1)

    // Kategori sistem dibuat trigger migrasi, bukan seed.
    const infaq = byCode('infaq-jumat')
    expect(infaq.some((r) => r.name === 'Saldo Awal' && r.system_key?.startsWith('opening:'))).toBe(true)
    // Kategori transfer dibuat RPC create_transfer_pair saat pertama dipakai,
    // jadi seed yang baru dijalankan tidak memilikinya.
    expect(infaq.some((r) => r.name === 'Transfer Keluar')).toBe(false)
    const zakat = byCode('zakat-maal')
    expect(zakat.some((r) => r.name === 'Penyaluran Zakat')).toBe(false)

    // Total kategori infaq-jumat: Saldo Awal + Kotak + Jumat 1-5 = 7
    expect(infaq).toHaveLength(7)
  })

  it('seed tidak bisa dijalankan anon (RLS tetap membatasi)', async () => {
    // Seed dijalankan sebagai pemilik (migration role). Pastikan anon
    // tetap tidak bisa menulis funds setelahnya.
    await expect(
      asUser(harness.db, null, async () => {
        await harness.db.exec(`insert into funds (code, name, kind) values ('x', 'X', 'umum')`)
      })
    ).rejects.toThrow()
  })
})
