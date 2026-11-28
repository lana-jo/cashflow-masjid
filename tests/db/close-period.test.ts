// Uji tutup buku: B8 (menolak draft) dan B9 (snapshot hanya via prosedur).
// Snapshot adalah dasar laporan publik, jadi angka yang salah di sini
// berarti laporan masjid yang salah.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDatabase, asUser, type TestDatabase } from './harness'

let harness: TestDatabase

const ADMIN_ID = '00000000-0000-0000-0000-0000000000a1'

interface Fund {
  fundId: string
  incomeCategory: string
  expenseCategory: string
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

async function createFund(code: string, kind = 'umum'): Promise<Fund> {
  return asUser(harness.db, ADMIN_ID, async () => {
    const fund = await harness.db.query(
      `insert into funds (code, name, kind) values ($1, $2, $3) returning id`,
      [code, `Dana ${code}`, kind]
    )
    const fundId = fund.rows[0].id as string

    const cats = await harness.db.query(
      `insert into categories (fund_id, direction, name)
       values ($1, 'income', 'Infaq Jumat'), ($1, 'expense', 'Kebersihan')
       returning id, direction`,
      [fundId]
    )
    const rows = cats.rows as Array<{ id: string, direction: string }>
    return {
      fundId,
      incomeCategory: rows.find((row) => row.direction === 'income')!.id,
      expenseCategory: rows.find((row) => row.direction === 'expense')!.id
    }
  })
}

async function addTx(input: {
  fund: Fund
  direction: 'income' | 'expense'
  amount: string
  occurredOn: string
  status?: 'draft' | 'published'
}): Promise<void> {
  await asUser(harness.db, ADMIN_ID, async () => {
    await harness.db.query(
      `insert into transactions
         (fund_id, category_id, type, amount, occurred_on, description, status)
       values ($1, $2, $3, $4, $5, 'uji tutup buku', $6)`,
      [
        input.fund.fundId,
        input.direction === 'income' ? input.fund.incomeCategory : input.fund.expenseCategory,
        input.direction,
        input.amount,
        input.occurredOn,
        input.status ?? 'published'
      ]
    )
  })
}

async function periodId(yearMonth: string): Promise<string> {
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

describe('tutup buku', () => {
  it('B8: menutup periode dengan transaksi draft ditolak', async () => {
    const fund = await createFund('b8-draft')
    const id = await periodId('2027-01-01')

    await addTx({ fund, direction: 'income', amount: '50000', occurredOn: '2027-01-10', status: 'draft' })

    let message = ''
    try {
      await asUser(harness.db, ADMIN_ID, () =>
        harness.db.query(`select public.close_period($1)`, [id])
      )
    } catch (error) {
      message = String(error)
    }
    expect(message).toContain('transaksi draft')
  })

  it('tutup buku menghitung snapshot dengan aritmetika benar', async () => {
    const fund = await createFund('b8-ok')
    const id = await periodId('2027-02-01')

    await addTx({ fund, direction: 'income', amount: '1000000', occurredOn: '2027-02-05' })
    await addTx({ fund, direction: 'income', amount: '250000', occurredOn: '2027-02-12' })
    await addTx({ fund, direction: 'expense', amount: '150000', occurredOn: '2027-02-20' })

    await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(`select public.close_period($1)`, [id])
    )

    const snapshot = await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(
        `select opening_balance::text as o, total_income::text as i,
                total_expense::text as e, closing_balance::text as c
         from period_fund_snapshots
         where period_id = $1 and fund_id = $2`,
        [id, fund.fundId]
      )
    )

    const row = snapshot.rows[0] as Record<string, string>
    expect(row.o).toBe('0')
    expect(row.i).toBe('1250000')
    expect(row.e).toBe('150000')
    expect(row.c).toBe('1100000')
  })

  it('snapshot periode berikutnya memakai saldo akhir periode sebelumnya', async () => {
    const fund = await createFund('b8-carry')
    const jan = await periodId('2027-03-01')
    const feb = await periodId('2027-04-01')

    await addTx({ fund, direction: 'income', amount: '400000', occurredOn: '2027-03-10' })
    await asUser(harness.db, ADMIN_ID, () => harness.db.query(`select public.close_period($1)`, [jan]))

    await addTx({ fund, direction: 'expense', amount: '100000', occurredOn: '2027-04-10' })
    await asUser(harness.db, ADMIN_ID, () => harness.db.query(`select public.close_period($1)`, [feb]))

    const rows = await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(
        `select p.year_month::text as ym, s.opening_balance::text as o, s.closing_balance::text as c
         from period_fund_snapshots s join periods p on p.id = s.period_id
         where s.fund_id = $1 order by p.year_month`,
        [fund.fundId]
      )
    )

    const [march, april] = rows.rows as Array<{ ym: string, o: string, c: string }>
    expect(march.c).toBe('400000')
    expect(april.o).toBe('400000')
    expect(april.c).toBe('300000')
  })

  it('B9: insert langsung ke snapshot ditolak walau sebagai admin', async () => {
    const fund = await createFund('b9-direct')
    const id = await periodId('2027-05-01')
    await addTx({ fund, direction: 'income', amount: '10000', occurredOn: '2027-05-03' })
    await asUser(harness.db, ADMIN_ID, () => harness.db.query(`select public.close_period($1)`, [id]))

    let message = ''
    try {
      await asUser(harness.db, ADMIN_ID, () =>
        harness.db.query(
          `insert into period_fund_snapshots
             (period_id, fund_id, opening_balance, total_income, total_expense, closing_balance)
           values ($1, $2, 0, 999, 0, 999)`,
          [id, fund.fundId]
        )
      )
    } catch (error) {
      message = String(error)
    }
    expect(message).toContain('permission denied')
  })

  it('menutup periode dua kali ditolak', async () => {
    const fund = await createFund('b8-twice')
    const id = await periodId('2027-06-01')
    await addTx({ fund, direction: 'income', amount: '10000', occurredOn: '2027-06-03' })

    await asUser(harness.db, ADMIN_ID, () => harness.db.query(`select public.close_period($1)`, [id]))

    let message = ''
    try {
      await asUser(harness.db, ADMIN_ID, () => harness.db.query(`select public.close_period($1)`, [id]))
    } catch (error) {
      message = String(error)
    }
    expect(message).toContain('tidak bisa ditutup lagi')
  })

  it('publish ditolak bila periode masih open, diterima setelah closed', async () => {
    const fund = await createFund('publish-order')
    const id = await periodId('2027-07-01')
    await addTx({ fund, direction: 'income', amount: '10000', occurredOn: '2027-07-03' })

    let message = ''
    try {
      await asUser(harness.db, ADMIN_ID, () =>
        harness.db.query(`select public.publish_period($1)`, [id])
      )
    } catch (error) {
      message = String(error)
    }
    expect(message).toContain('harus ditutup dulu')

    await asUser(harness.db, ADMIN_ID, () => harness.db.query(`select public.close_period($1)`, [id]))
    await asUser(harness.db, ADMIN_ID, () => harness.db.query(`select public.publish_period($1)`, [id]))

    const res = await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(`select status::text as s from periods where id = $1`, [id])
    )
    expect((res.rows[0] as { s: string }).s).toBe('published')
  })

  it('transaksi di periode published tidak bisa diubah', async () => {
    const fund = await createFund('published-lock')
    const id = await periodId('2027-08-01')
    await addTx({ fund, direction: 'income', amount: '10000', occurredOn: '2027-08-03' })

    await asUser(harness.db, ADMIN_ID, () => harness.db.query(`select public.close_period($1)`, [id]))
    await asUser(harness.db, ADMIN_ID, () => harness.db.query(`select public.publish_period($1)`, [id]))

    let message = ''
    try {
      await asUser(harness.db, ADMIN_ID, () =>
        harness.db.query(
          `update transactions set description = 'diubah' where fund_id = $1`,
          [fund.fundId]
        )
      )
    } catch (error) {
      message = String(error)
    }
    expect(message).toContain('tidak bisa diubah')
  })

  it('anon hanya melihat periode published', async () => {
    const openFund = await createFund('anon-open')
    const openId = await periodId('2027-09-01')
    await addTx({ fund: openFund, direction: 'income', amount: '10000', occurredOn: '2027-09-03' })

    const closedFund = await createFund('anon-published')
    const closedId = await periodId('2027-10-01')
    await addTx({ fund: closedFund, direction: 'income', amount: '10000', occurredOn: '2027-10-03' })
    await asUser(harness.db, ADMIN_ID, () => harness.db.query(`select public.close_period($1)`, [closedId]))
    await asUser(harness.db, ADMIN_ID, () => harness.db.query(`select public.publish_period($1)`, [closedId]))

    // Hasil aman bisa dua bentuk: nol baris (RLS menyaring) atau galat
    // permission denied (revoke all menutup tabel). Yang tidak boleh:
    // anon melihat periode yang belum terbit.
    let ids: string[] = []
    let denied = false
    try {
      await asUser(harness.db, null, async () => {
        const res = await harness.db.query(`select id::text as id from periods`)
        ids = (res.rows as Array<{ id: string }>).map((row) => row.id)
      })
    } catch (error) {
      denied = true
      expect(String(error)).toContain('permission denied')
    }

    if (!denied) {
      expect(ids).toContain(closedId)
      expect(ids).not.toContain(openId)
    }
  })
})
