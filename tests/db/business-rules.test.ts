// Uji aturan bisnis B1-B7 di database sungguhan (PGlite).
// Setiap test mengharapkan penolakan: aturan yang tidak menolak berarti
// migrasinya salah, bukan datanya.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDatabase, asUser, type TestDatabase } from './harness'

let harness: TestDatabase

beforeAll(async () => {
  harness = await createTestDatabase()
  // RLS aktif di semua tabel, jadi admin harus ada sebelum test lain
  // menulis apa pun sebagai admin.
  await seedAdmin()
}, 120_000)

afterAll(async () => {
  await harness.close()
})

/** Admin id yang sudah terdaftar sebagai profil aktif. */
const ADMIN_ID = '00000000-0000-0000-0000-000000000001'
const OTHER_ID = '00000000-0000-0000-0000-000000000002'

async function seedAdmin(): Promise<void> {
  await harness.db.exec(`
    insert into auth.users (id, email) values
      ('${ADMIN_ID}', 'admin@test.local'),
      ('${OTHER_ID}', 'other@test.local')
    on conflict do nothing;

    insert into profiles (id, email, role, is_active)
    values ('${ADMIN_ID}', 'admin@test.local', 'admin', true)
    on conflict (id) do nothing;
  `)
}
interface SeedFundResult {
  fundId: string
  categoryIdIncome: string
  categoryIdExpense: string
}

async function seedFund(kind: string, code: string): Promise<SeedFundResult> {
  return asUser(harness.db, ADMIN_ID, async () => {
    const res = await harness.db.query(
      `insert into funds (code, name, kind) values ($1, $2, $3) returning id`,
      [code, `Dana ${code}`, kind]
    )
    const fundId = res.rows[0].id as string

    const cats = await harness.db.query(
      `insert into categories (fund_id, direction, name, sort_order)
       values ($1, 'income', 'Pemasukan', 1), ($1, 'expense', 'Pengeluaran', 2)
       returning id, direction`,
      [fundId]
    )
    const rows = cats.rows as Array<{ id: string, direction: string }>
    const income = rows.find((row) => row.direction === 'income')!.id
    const expense = rows.find((row) => row.direction === 'expense')!.id
    return { fundId, categoryIdIncome: income, categoryIdExpense: expense }
  })
}

async function addTransaction(tx: {
  fundId: string
  categoryId: string
  type: string
  amount: string
  description?: string
  transferId?: string
}): Promise<string> {
  return asUser(harness.db, ADMIN_ID, async () => {
    const res = await harness.db.query(
      `insert into transactions (fund_id, category_id, type, amount, occurred_on, description, transfer_id)
       values ($1, $2, $3, $4, '2026-11-05', $5, $6) returning id`,
      [
        tx.fundId,
        tx.categoryId,
        tx.type,
        tx.amount,
        tx.description ?? '',
        tx.transferId ?? null
      ]
    )
    return res.rows[0].id as string
  })
}

/** Menjalankan pernyataan sebagai admin, mengembalikan galat bila ditolak. */
async function expectRejected(
  statement: string,
  params: unknown[] = []
): Promise<string> {
  let message = ''
  try {
    await asUser(harness.db, ADMIN_ID, () => harness.db.query(statement, params))
  } catch (error) {
    message = error instanceof Error ? error.message : String(error)
  }
  expect(message, 'seharusnya ditolak database').not.toBe('')
  return message
}

describe('aturan bisnis B1-B7', () => {
  it('B6: nominal nol atau negatif ditolak', async () => {
    const f = await seedFund('umum', 'b6-umum')
    const msg = await expectRejected(
      `insert into transactions (fund_id, category_id, type, amount, occurred_on, description)
       values ($1, $2, 'income', 0, '2026-11-05', 'x')`,
      [f.fundId, f.categoryIdIncome]
    )
    expect(msg).toContain('transactions_amount_positive')
  })

  it('B1: kategori dari dana lain ditolak oleh FK komposit', async () => {
    const a = await seedFund('umum', 'b1-a')
    const b = await seedFund('umum', 'b1-b')
    const msg = await expectRejected(
      `insert into transactions (fund_id, category_id, type, amount, occurred_on, description)
       values ($1, $2, 'income', 10000, '2026-11-05', 'x')`,
      [a.fundId, b.categoryIdIncome]
    )
    expect(msg).toContain('transactions_category_fund_match')
  })

  it('B2: kategori pengeluaran dipakai untuk pemasukan ditolak', async () => {
    const f = await seedFund('umum', 'b2-umum')
    const msg = await expectRejected(
      `insert into transactions (fund_id, category_id, type, amount, occurred_on, description)
       values ($1, $2, 'income', 10000, '2026-11-05', 'x')`,
      [f.fundId, f.categoryIdExpense]
    )
    expect(msg).toContain('bukan kategori pemasukan')
  })

  it('B2: kategori pemasukan dipakai untuk pengeluaran ditolak', async () => {
    const f = await seedFund('umum', 'b2b-umum')
    const msg = await expectRejected(
      `insert into transactions (fund_id, category_id, type, amount, occurred_on, description)
       values ($1, $2, 'expense', 10000, '2026-11-05', 'beli lampu')`,
      [f.fundId, f.categoryIdIncome]
    )
    expect(msg).toContain('bukan kategori pengeluaran')
  })

  it('B4: pengeluaran manual di dana zakat ditolak', async () => {
    const f = await seedFund('zakat', 'b4-zakat')
    const msg = await expectRejected(
      `insert into transactions (fund_id, category_id, type, amount, occurred_on, description)
       values ($1, $2, 'expense', 50000, '2026-11-05', 'beli sembako')`,
      [f.fundId, f.categoryIdExpense]
    )
    expect(msg).toContain('dana zakat tidak boleh punya pengeluaran manual')
  })

  it('B4: pengeluaran di dana non-zakat boleh', async () => {
    const f = await seedFund('umum', 'b4-ok')
    const id = await addTransaction({
      fundId: f.fundId,
      categoryId: f.categoryIdExpense,
      type: 'expense',
      amount: '50000',
      description: 'beli sembako'
    })
    expect(id).toBeTruthy()
  })

  it('B5: transfer dengan nominal berbeda ditolak', async () => {
    const a = await seedFund('umum', 'b5-a')
    const b = await seedFund('umum', 'b5-b')
    const transferId = crypto.randomUUID()

    await addTransaction({
      fundId: a.fundId,
      categoryId: a.categoryIdExpense,
      type: 'transfer_out',
      amount: '10000',
      description: 'transfer ke b',
      transferId
    })

    const msg = await expectRejected(
      `insert into transactions (fund_id, category_id, type, amount, occurred_on, description, transfer_id)
       values ($1, $2, 'transfer_in', 99999, '2026-11-05', 'transfer dari a', $3)`,
      [b.fundId, b.categoryIdIncome, transferId]
    )
    expect(msg).toContain('kaki transfer tidak cocok')
  })

  it('B5: dua kaki transfer di dana yang sama ditolak', async () => {
    const a = await seedFund('umum', 'b5c-a')
    const transferId = crypto.randomUUID()

    await addTransaction({
      fundId: a.fundId,
      categoryId: a.categoryIdExpense,
      type: 'transfer_out',
      amount: '10000',
      description: 'keluar',
      transferId
    })

    const msg = await expectRejected(
      `insert into transactions (fund_id, category_id, type, amount, occurred_on, description, transfer_id)
       values ($1, $2, 'transfer_in', 10000, '2026-11-05', 'masuk', $3)`,
      [a.fundId, a.categoryIdIncome, transferId]
    )
    expect(msg).toContain('dua kaki transfer tidak boleh di dana yang sama')
  })

  it('B5: transfer yang cocok diterima dan menyeimbangkan saldo', async () => {
    const a = await seedFund('umum', 'b5ok-a')
    const b = await seedFund('umum', 'b5ok-b')
    const transferId = crypto.randomUUID()

    await addTransaction({
      fundId: a.fundId,
      categoryId: a.categoryIdExpense,
      type: 'transfer_out',
      amount: '10000',
      description: 'keluar',
      transferId
    })
    await addTransaction({
      fundId: b.fundId,
      categoryId: b.categoryIdIncome,
      type: 'transfer_in',
      amount: '10000',
      description: 'masuk',
      transferId
    })

    const res = await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(
        `select count(*)::int as n from transactions where transfer_id = $1`,
        [transferId]
      )
    )
    expect(res.rows[0].n).toBe(2)
  })

  it('B3: transaksi di periode closed ditolak', async () => {
    const f = await seedFund('umum', 'b3-umum')
    await harness.db.exec(`
      insert into periods (year_month, status, closed_at)
      values ('2026-10-01', 'closed', now())
      on conflict (year_month) do update set status = 'closed', closed_at = now();
    `)

    const msg = await expectRejected(
      `insert into transactions (fund_id, category_id, type, amount, occurred_on, description)
       values ($1, $2, 'income', 10000, '2026-10-05', 'x')`,
      [f.fundId, f.categoryIdIncome]
    )
    expect(msg).toContain('terkunci')
  })

  it('B3: transaksi di periode open diterima dan period_id terisi otomatis', async () => {
    const f = await seedFund('umum', 'b3-open')
    const id = await addTransaction({
      fundId: f.fundId,
      categoryId: f.categoryIdIncome,
      type: 'income',
      amount: '10000',
      description: 'donasi'
    })

    const res = await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(
        `select to_char(p.year_month, 'YYYY-MM') as ym
         from transactions t join periods p on p.id = t.period_id
         where t.id = $1`,
        [id]
      )
    )
    expect(res.rows[0].ym).toBe('2026-11')
  })

  it('B7: transaksi di atas Rp1.000.000 tanpa bukti ditolak saat diterbitkan', async () => {
    const f = await seedFund('umum', 'b7-umum')
    const id = await addTransaction({
      fundId: f.fundId,
      categoryId: f.categoryIdIncome,
      type: 'income',
      amount: '2000000',
      description: 'donasi besar'
    })

    const msg = await expectRejected(
      `update transactions set status = 'published' where id = $1`,
      [id]
    )
    expect(msg).toContain('wajib punya bukti')
  })

  it('B7: dengan lampiran, transaksi besar boleh terbit', async () => {
    const f = await seedFund('umum', 'b7-ok')
    const id = await addTransaction({
      fundId: f.fundId,
      categoryId: f.categoryIdIncome,
      type: 'income',
      amount: '2000000',
      description: 'donasi besar berkuitan'
    })

    await asUser(harness.db, ADMIN_ID, async () => {
      await harness.db.query(
        `insert into attachments (transaction_id, storage_path, mime, size_bytes, redaction_status)
         values ($1, 'receipts/2026/aa.webp', 'image/webp', 30000, 'no_pii')`,
        [id]
      )
    })

    await asUser(harness.db, ADMIN_ID, async () => {
      await harness.db.query(`update transactions set status = 'published' where id = $1`, [id])
    })

    const res = await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(`select status from transactions where id = $1`, [id])
    )
    expect(res.rows[0].status).toBe('published')
  })

  it('B7: menghapus satu-satunya lampiran dari transaksi terbit ditolak', async () => {
    const f = await seedFund('umum', 'b7-del')
    const id = await addTransaction({
      fundId: f.fundId,
      categoryId: f.categoryIdIncome,
      type: 'income',
      amount: '2000000',
      description: 'donasi besar berkuitan'
    })

    await asUser(harness.db, ADMIN_ID, async () => {
      await harness.db.query(
        `insert into attachments (transaction_id, storage_path, mime, size_bytes, redaction_status)
         values ($1, 'receipts/2026/bb.webp', 'image/webp', 30000, 'no_pii')`,
        [id]
      )
      await harness.db.query(`update transactions set status = 'published' where id = $1`, [id])
    })

    const msg = await expectRejected(
      `delete from attachments where transaction_id = $1`,
      [id]
    )
    expect(msg).toContain('wajib punya bukti')
  })

  it('lampiran keempat pada transaksi yang sama ditolak', async () => {
    const f = await seedFund('umum', 'att-max')
    const id = await addTransaction({
      fundId: f.fundId,
      categoryId: f.categoryIdIncome,
      type: 'income',
      amount: '10000',
      description: 'donasi'
    })

    await asUser(harness.db, ADMIN_ID, async () => {
      for (let i = 0; i < 3; i++) {
        await harness.db.query(
          `insert into attachments (transaction_id, storage_path, mime, size_bytes, redaction_status)
           values ($1, $2, 'image/webp', 30000, 'no_pii')`,
          [id, `receipts/2026/max-${i}.webp`]
        )
      }
    })

    const msg = await expectRejected(
      `insert into attachments (transaction_id, storage_path, mime, size_bytes, redaction_status)
       values ($1, 'receipts/2026/max-3.webp', 'image/webp', 30000, 'no_pii')`,
      [id]
    )
    expect(msg).toContain('batas maksimum')
  })

  it('RLS: anon tidak bisa membaca tabel transaksi mentah', async () => {
    const f = await seedFund('umum', 'rls-umum')
    await addTransaction({
      fundId: f.fundId,
      categoryId: f.categoryIdIncome,
      type: 'income',
      amount: '10000',
      description: 'donasi anon'
    })

    // Dua hasil sama-sama aman: galat permission denied (revoke all) atau
    // nol baris (RLS menyaring). Yang tidak boleh terjadi adalah anon
    // melihat satu baris pun.
    let visible: number | null = null
    let denied = false
    try {
      await asUser(harness.db, null, async () => {
        const res = await harness.db.query(`select count(*)::int as n from transactions`)
        visible = res.rows[0].n as number
      })
    } catch (error) {
      denied = true
      expect(String(error)).toContain('permission denied')
    }

    expect(denied || visible === 0).toBe(true)
  })

  it('RLS: admin bisa membaca transaksi', async () => {
    await seedAdmin()
    const f = await seedFund('umum', 'rls-admin')
    await addTransaction({
      fundId: f.fundId,
      categoryId: f.categoryIdIncome,
      type: 'income',
      amount: '10000',
      description: 'donasi admin'
    })

    await asUser(harness.db, ADMIN_ID, async () => {
      const res = await harness.db.query(
        `select count(*)::int as n from transactions where fund_id = $1`,
        [f.fundId]
      )
      expect(res.rows[0].n).toBe(1)
    })
  })

  it('RLS: pengguna tanpa profil admin tidak bisa membaca transaksi', async () => {
    await seedAdmin()
    const f = await seedFund('umum', 'rls-other')
    await addTransaction({
      fundId: f.fundId,
      categoryId: f.categoryIdIncome,
      type: 'income',
      amount: '10000',
      description: 'donasi user lain'
    })

    await asUser(harness.db, OTHER_ID, async () => {
      const res = await harness.db.query(
        `select count(*)::int as n from transactions where fund_id = $1`,
        [f.fundId]
      )
      expect(res.rows[0].n).toBe(0)
    })
  })

  it('RLS: anon tidak bisa menulis tabel mana pun', async () => {
    const f = await seedFund('umum', 'rls-write')
    await expectRejectedByAnon(
      `insert into funds (code, name, kind) values ('rls-write-anon', 'x', 'umum')`
    )
    await expectRejectedByAnon(
      `insert into transactions (fund_id, category_id, type, amount, occurred_on, description)
       values ($1, $2, 'income', 10000, '2026-11-05', 'x')`,
      [f.fundId, f.categoryIdIncome]
    )
    await expectRejectedByAnon(
      `update transactions set description = 'diubah anon' where fund_id = $1`,
      [f.fundId]
    )
  })

  it('RLS: anon tidak bisa membaca lampiran dan mustahik', async () => {
    const f = await seedFund('umum', 'rls-att')
    const txId = await addTransaction({
      fundId: f.fundId,
      categoryId: f.categoryIdIncome,
      type: 'income',
      amount: '10000',
      description: 'bukti'
    })
    await asUser(harness.db, ADMIN_ID, async () => {
      await harness.db.query(
        `insert into attachments (transaction_id, storage_path, mime, size_bytes, redaction_status)
         values ($1, 'receipts/rls-test.webp', 'image/webp', 30000, 'no_pii')`,
        [txId]
      )
    })

    await expectRejectedByAnon(`select count(*) from attachments`)
    await expectRejectedByAnon(`select count(*) from mustahik`)
    await expectRejectedByAnon(`select count(*) from profiles`)

    // View publik memang boleh dibaca anon; yang dilarang adalah tabel
    // mentah. View sendiri sudah menyaring status transaksi, soft delete,
    // dan redaction_status pending. Hitungannya dibandingkan dengan isi
    // view yang dibaca sebagai admin, bukan diasumsikan kosong, karena
    // test lain bisa menambah lampiran terbit di database yang sama.
    const raw = await asUser(harness.db, ADMIN_ID, async () => {
      const res = await harness.db.query(
        `select count(*)::int as n from attachments a
         join transactions t on t.id = a.transaction_id
         where t.status = 'published' and t.deleted_at is null
           and a.redaction_status <> 'pending'`
      )
      return res.rows[0].n as number
    })
    await asUser(harness.db, null, async () => {
      const view = await harness.db.query(
        `select count(*)::int as n from v_public_attachments`
      )
      expect(view.rows[0].n).toBe(raw)
    })
  })
})

/** Menjalankan pernyataan sebagai anon, mengharapkan penolakan. */
async function expectRejectedByAnon(
  statement: string,
  params: unknown[] = []
): Promise<void> {
  let message = ''
  try {
    await asUser(harness.db, null, () => harness.db.query(statement, params))
  } catch (error) {
    message = error instanceof Error ? error.message : String(error)
  }
  expect(message, 'seharusnya ditolak untuk anon').toContain('permission denied')
}
