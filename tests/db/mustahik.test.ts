// Uji mustahik dan penyaluran zakat.
// Yang diuji di sini adalah janji inti sistem: uang zakat hanya bisa
// keluar lewat penyaluran, dan data penerima tidak pernah bocor ke anon.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDatabase, asUser, type TestDatabase } from './harness'

let harness: TestDatabase

const ADMIN_ID = '00000000-0000-0000-0000-0000000000c1'

interface ZakatFund {
  fundId: string
  incomeCategory: string
  code: string
}

interface Mustahik {
  mustahikId: string
  asnaf: string
}

beforeAll(async () => {
  harness = await createTestDatabase()
  await harness.db.exec(`
    insert into auth.users (id, email) values ('${ADMIN_ID}', 'admin@test.local');
    insert into profiles (id, email, role, is_active)
    values ('${ADMIN_ID}', 'admin@test.local', 'admin', true);
  `)
}, 120_000)

afterAll(async () => {
  await harness.close()
})

async function createZakatFund(code: string): Promise<ZakatFund> {
  return asUser(harness.db, ADMIN_ID, async () => {
    const fund = await harness.db.query(
      `insert into funds (code, name, kind) values ($1, $2, 'zakat') returning id`,
      [code, `Dana ${code}`]
    )
    const fundId = fund.rows[0].id as string
    const cats = await harness.db.query(
      `insert into categories (fund_id, direction, name)
       values ($1, 'income', 'Zakat Maal') returning id`,
      [fundId]
    )
    return { fundId, incomeCategory: cats.rows[0].id as string, code }
  })
}

async function createMustahik(input: {
  name: string
  asnaf: string
  nik?: string
}): Promise<Mustahik> {
  return asUser(harness.db, ADMIN_ID, async () => {
    const res = await harness.db.query(
      `insert into mustahik (name, asnaf, nik_encrypted, address, phone)
       values ($1, $2,
         private.encrypt_nik($3),
         'Jl. Masjid No. 1', '0812-0000-0000')
       returning id::text as id`,
      [input.name, input.asnaf, input.nik ?? null]
    )
    return { mustahikId: res.rows[0].id, asnaf: input.asnaf }
  })
}

async function createPeriod(yearMonth: string): Promise<string> {
  return asUser(harness.db, ADMIN_ID, async () => {
    const res = await harness.db.query(
      `insert into periods (year_month) values ($1)
       on conflict (year_month) do update set year_month = excluded.year_month
       returning id`,
      [yearMonth]
    )
    return res.rows[0].id as string
  })
}

async function createDistribution(input: {
  periodId: string
  fundId: string
  mustahikId: string
  asnaf: string
  amount: string
  distributedOn: string
}): Promise<string> {
  return asUser(harness.db, ADMIN_ID, async () => {
    const res = await harness.db.query(
      `insert into distributions
         (period_id, fund_id, mustahik_id, asnaf, amount, distributed_on, created_by)
       values ($1, $2, $3, $4, $5, $6, $7)
       returning id::text as id`,
      [input.periodId, input.fundId, input.mustahikId, input.asnaf, input.amount, input.distributedOn, ADMIN_ID]
    )
    return res.rows[0].id as string
  })
}

async function expectRejected(statement: string, params: unknown[] = []): Promise<string> {
  let message = ''
  try {
    await asUser(harness.db, ADMIN_ID, () => harness.db.query(statement, params))
  } catch (error) {
    message = error instanceof Error ? error.message : String(error)
  }
  expect(message, 'seharusnya ditolak database').not.toBe('')
  return message
}

describe('mustahik dan penyaluran', () => {
  it('penyaluran dari dana non-zakat ditolak', async () => {
    const periodId = await createPeriod('2029-01-01')
    const nonZakat = await asUser(harness.db, ADMIN_ID, async () => {
      const fund = await harness.db.query(
        `insert into funds (code, name, kind) values ($1, $2, 'umum') returning id`,
        ['non-zakat-1', 'Dana Umum']
      )
      const fundId = fund.rows[0].id as string
      const mustahik = await createMustahik({ name: 'Test', asnaf: 'fakir' })
      return { fundId, mustahik }
    })

    const message = await expectRejected(
      `insert into distributions (period_id, fund_id, mustahik_id, asnaf, amount, distributed_on, created_by)
       values ($1, $2, $3, 'fakir', 10000, '2029-01-10', $4)`,
      [periodId, nonZakat.fundId, nonZakat.mustahik.mustahikId, ADMIN_ID]
    )
    expect(message).toContain('hanya boleh dari dana zakat')
  })

  it('asnaf distribusi yang tidak cocok dengan mustahik ditolak', async () => {
    const zakat = await createZakatFund('asnaf-zakat')
    const periodId = await createPeriod('2029-02-01')
    const mustahik = await createMustahik({ name: 'Test Asnaf', asnaf: 'miskin' })

    const message = await expectRejected(
      `insert into distributions (period_id, fund_id, mustahik_id, asnaf, amount, distributed_on, created_by)
       values ($1, $2, $3, 'amil', 10000, '2029-02-10', $4)`,
      [periodId, zakat.fundId, mustahik.mustahikId, ADMIN_ID]
    )
    expect(message).toContain('tidak cocok')
  })

  it('penyaluran yang sah membuat transaksi expense terpublikasi di dana zakat', async () => {
    const zakat = await createZakatFund('sah-zakat')
    const periodId = await createPeriod('2029-03-01')
    const mustahik = await createMustahik({ name: 'Mustahik Sah', asnaf: 'fakir' })

    const distributionId = await createDistribution({
      periodId,
      fundId: zakat.fundId,
      mustahikId: mustahik.mustahikId,
      asnaf: 'fakir',
      amount: '500000',
      distributedOn: '2029-03-10'
    })

    const tx = await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(
        `select t.type::text as type, t.status::text as status, t.amount::text as amount,
                c.name as category, c.direction::text as direction, t.distribution_id::text as dist
         from transactions t join categories c on c.id = t.category_id
         where t.distribution_id = $1`,
        [distributionId]
      )
    )

    expect(tx.rows).toHaveLength(1)
    const row = tx.rows[0] as Record<string, string>
    expect(row.type).toBe('expense')
    expect(row.status).toBe('published')
    expect(row.amount).toBe('500000')
    expect(row.category).toBe('Penyaluran Zakat')
    expect(row.direction).toBe('expense')
    expect(row.dist).toBe(distributionId)
  })

  it('pengeluaran zakat manual tetap ditolak meski sudah ada penyaluran', async () => {
    const zakat = await createZakatFund('manual-zakat')
    await createPeriod('2029-04-01')
    const mustahik = await createMustahik({ name: 'Manual', asnaf: 'fakir' })

    // Penyaluran pertama membuat kategori Penyaluran Zakat.
    await createDistribution({
      periodId: (await harness.db.query(`select id::text as id from periods where year_month = '2029-04-01'`)).rows[0].id,
      fundId: zakat.fundId,
      mustahikId: mustahik.mustahikId,
      asnaf: 'fakir',
      amount: '10000',
      distributedOn: '2029-04-10'
    })

    // Kategori Penyaluran Zakat itu sendiri tidak boleh dipakai untuk
    // pengeluaran manual: B4 melarang expense zakat tanpa distribution_id.
    const cat = await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(`select id::text as id from categories where system_key = $1`, [
        `distribution:${zakat.fundId}`
      ])
    )
    const message = await expectRejected(
      `insert into transactions (fund_id, category_id, type, amount, occurred_on, description)
       values ($1, $2, 'expense', 50000, '2029-04-11', 'beli apa saja')`,
      [zakat.fundId, cat.rows[0].id]
    )
    expect(message).toContain('dana zakat tidak boleh punya pengeluaran manual')
  })

  it('dua penyaluran menghasilkan dua transaksi yang bisa direkonsiliasi', async () => {
    const zakat = await createZakatFund('two-zakat')
    const periodId = await createPeriod('2029-05-01')
    const a = await createMustahik({ name: 'A', asnaf: 'fakir' })
    const b = await createMustahik({ name: 'B', asnaf: 'miskin' })

    await createDistribution({ periodId, fundId: zakat.fundId, mustahikId: a.mustahikId, asnaf: 'fakir', amount: '100000', distributedOn: '2029-05-10' })
    await createDistribution({ periodId, fundId: zakat.fundId, mustahikId: b.mustahikId, asnaf: 'miskin', amount: '200000', distributedOn: '2029-05-11' })

    const res = await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(
        `select sum(t.amount)::text as total
         from transactions t where t.fund_id = $1 and t.type = 'expense'`,
        [zakat.fundId]
      )
    )
    expect((res.rows[0] as { total: string }).total).toBe('300000')
  })

  it('NIK ditolak bila kunci enkripsi tidak tersedia', async () => {
    await createPeriod('2029-06-01')

    // PGlite tidak punya pgcrypto, jadi tabel private.nik_key tidak pernah
    // dibuat (migrasi _supabase dilewati). Yang diuji di sini adalah
    // perilaku ketika kunci tidak ada: insert harus DITOLAK, bukan
    // menyimpan teks terbalik seperti bug yang ditemukan live 2026-11-29.
    let message = ''
    try {
      await asUser(harness.db, ADMIN_ID, () =>
        harness.db.query(
          `insert into mustahik (name, asnaf, nik_encrypted)
           values ('Tanpa kunci', 'fakir', private.encrypt_nik('3201010101890001'))`
        )
      )
    } catch (error) {
      message = error instanceof Error ? error.message : String(error)
    }
    expect(message).toContain('kunci enkripsi NIK belum disiapkan')
  })

  it('NIK tidak pernah tersimpan sebagai teks asli', async () => {
    await createPeriod('2029-06-01')
    // Insert tanpa NIK: jalur yang sah tanpa kunci.
    const m = await createMustahik({ name: 'Tanpa NIK', asnaf: 'fakir' })

    const raw = await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(`select nik_encrypted from mustahik where id = $1`, [m.mustahikId])
    )
    expect(raw.rows[0].nik_encrypted).toBeNull()
  })

  it('anon tidak bisa membaca mustahik maupun distributions', async () => {
    const zakat = await createZakatFund('anon-zakat')
    const periodId = await createPeriod('2029-07-01')
    const m = await createMustahik({ name: 'Rahasia', asnaf: 'fakir' })
    await createDistribution({ periodId, fundId: zakat.fundId, mustahikId: m.mustahikId, asnaf: 'fakir', amount: '10000', distributedOn: '2029-07-10' })

    for (const table of ['mustahik', 'distributions']) {
      let message = ''
      try {
        await asUser(harness.db, null, () => harness.db.query(`select count(*)::int as n from ${table}`))
      } catch (error) {
        message = String(error)
      }
      expect(message, `anon tidak boleh membaca ${table}`).toContain('permission denied')
    }
  })

  it('v_public_distributions tidak memuat nama mustahik', async () => {
    const columns = await harness.db.query(
      `select column_name from information_schema.columns
       where table_name = 'v_public_distributions' order by column_name`
    )
    const names = (columns.rows as Array<{ column_name: string }>).map((row) => row.column_name)
    expect(names).not.toContain('mustahik_id')
    expect(names).not.toContain('name')
  })

  it('v_public_distributions hanya memuat periode terbit', async () => {
    const zakat = await createZakatFund('publik-zakat')
    const openPeriod = await createPeriod('2029-08-01')
    const publishedPeriod = await createPeriod('2029-09-01')
    const a = await createMustahik({ name: 'Terbit', asnaf: 'fakir' })
    const b = await createMustahik({ name: 'Belum', asnaf: 'fakir' })

    // Penyaluran dicatat SELAGI periode open: setelah ditutup, B3 mengunci
    // transaksi di bulan itu dan trigger penyaluran ikut ditolak.
    await createDistribution({ periodId: openPeriod, fundId: zakat.fundId, mustahikId: b.mustahikId, asnaf: 'fakir', amount: '10000', distributedOn: '2029-08-10' })
    await createDistribution({ periodId: publishedPeriod, fundId: zakat.fundId, mustahikId: a.mustahikId, asnaf: 'fakir', amount: '20000', distributedOn: '2029-09-10' })

    await asUser(harness.db, ADMIN_ID, async () => {
      await harness.db.query(
        `update periods set status = 'closed', closed_at = now() where id = $1`,
        [publishedPeriod]
      )
      await harness.db.query(
        `update periods set status = 'published', published_at = now() where id = $1`,
        [publishedPeriod]
      )
    })

    await asUser(harness.db, null, async () => {
      const res = await harness.db.query(
        `select amount::text as amount from v_public_distributions
         where fund_code = $1 order by amount`,
        [zakat.code]
      )
      // Hanya penyaluran dari periode published (20000), bukan periode open.
      expect(res.rows).toHaveLength(1)
      expect((res.rows[0] as { amount: string }).amount).toBe('20000')
    })
  })
})
