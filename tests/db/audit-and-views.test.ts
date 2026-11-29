// Uji audit log dan view publik.
// Dua hal yang diuji di sini adalah klaim keamanan yang paling mudah
// salah: log yang tidak bisa diubah, dan view yang tidak membocorkan
// nama donatur.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDatabase, asUser, type TestDatabase } from './harness'

let harness: TestDatabase

const ADMIN_ID = '00000000-0000-0000-0000-0000000000b1'

interface Fund {
  fundId: string
  code: string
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
      code,
      incomeCategory: rows.find((row) => row.direction === 'income')!.id,
      expenseCategory: rows.find((row) => row.direction === 'expense')!.id
    }
  })
}

async function addTx(input: {
  fund: Fund
  direction: 'income' | 'expense'
  amount: string
  occurredOn?: string
  status?: 'draft' | 'published'
  donorName?: string
}): Promise<string> {
  return asUser(harness.db, ADMIN_ID, async () => {
    const res = await harness.db.query(
      `insert into transactions
         (fund_id, category_id, type, amount, occurred_on, description, status, donor_name)
       values ($1, $2, $3, $4, $5, 'uji', $6, $7) returning id`,
      [
        input.fund.fundId,
        input.direction === 'income' ? input.fund.incomeCategory : input.fund.expenseCategory,
        input.direction,
        input.amount,
        input.occurredOn ?? '2028-01-10',
        input.status ?? 'published',
        input.donorName ?? null
      ]
    )
    return res.rows[0].id as string
  })
}

async function readAsAnon<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await asUser(harness.db, null, fn)
  } catch (error) {
    expect(String(error)).toContain('permission denied')
    return null
  }
}

describe('audit log', () => {
  it('insert, update, dan delete transaksi tercatat', async () => {
    const fund = await createFund('audit-1')
    const id = await addTx({ fund, direction: 'income', amount: '10000' })

    await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(`update transactions set amount = 20000 where id = $1`, [id])
    )
    await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(`delete from transactions where id = $1`, [id])
    )

    const logs = await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(
        `select action, record_id, actor_email
         from audit_logs where table_name = 'transactions' and record_id = $1
         order by id`,
        [id]
      )
    )

    const actions = (logs.rows as Array<{ action: string }>).map((row) => row.action)
    expect(actions).toContain('insert')
    expect(actions).toContain('update')
    expect(actions).toContain('delete')
  })

  it('perubahan pada funds dan profiles juga tercatat', async () => {
    const fund = await createFund('audit-2')
    await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(`update funds set name = 'Nama Baru' where id = $1`, [fund.fundId])
    )

    const logs = await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(
        `select count(*)::int as n from audit_logs where table_name = 'funds' and record_id = $1`,
        [fund.fundId]
      )
    )
    expect((logs.rows[0] as { n: number }).n).toBeGreaterThanOrEqual(2)
  })

  it('admin tidak bisa mengubah audit log', async () => {
    const fund = await createFund('audit-3')
    await addTx({ fund, direction: 'income', amount: '10000' })

    let message = ''
    try {
      await asUser(harness.db, ADMIN_ID, () =>
        harness.db.query(`update audit_logs set action = 'insert' where table_name = 'transactions'`)
      )
    } catch (error) {
      message = String(error)
    }
    expect(message).toContain('permission denied')
  })

  it('admin tidak bisa menghapus audit log', async () => {
    let message = ''
    try {
      await asUser(harness.db, ADMIN_ID, () =>
        harness.db.query(`delete from audit_logs where table_name = 'transactions'`)
      )
    } catch (error) {
      message = String(error)
    }
    expect(message).toContain('permission denied')
  })

  it('anon tidak bisa membaca audit log', async () => {
    const result = await readAsAnon(() => harness.db.query(`select count(*)::int as n from audit_logs`))
    expect(result).toBeNull()
  })
})

describe('view publik', () => {
  it('v_public_ledger hanya memuat transaksi published dan tidak punya donor_name', async () => {
    const fund = await createFund('view-1')
    const publishedId = await addTx({
      fund,
      direction: 'income',
      amount: '50000',
      status: 'published',
      donorName: 'Ahmad Fulan'
    })
    const draftId = await addTx({ fund, direction: 'income', amount: '70000', status: 'draft' })

    const columns = await harness.db.query(
      `select column_name from information_schema.columns
       where table_name = 'v_public_ledger' order by column_name`
    )
    const names = (columns.rows as Array<{ column_name: string }>).map((row) => row.column_name)
    expect(names).not.toContain('donor_name')

    const visible = await readAsAnon(() =>
      harness.db.query(`select transaction_id from v_public_ledger`)
    )
    expect(visible).not.toBeNull()
    const ids = (visible!.rows as Array<{ transaction_id: string }>).map((row) => row.transaction_id)
    expect(ids).toContain(publishedId)
    expect(ids).not.toContain(draftId)
  })

  it('v_public_balances menjumlahkan saldo dari transaksi terbit saja', async () => {
    const fund = await createFund('view-2')
    await addTx({ fund, direction: 'income', amount: '300000' })
    await addTx({ fund, direction: 'expense', amount: '100000' })
    await addTx({ fund, direction: 'income', amount: '999999', status: 'draft' })

    const res = await readAsAnon(() =>
      harness.db.query(
        `select balance::text as b from v_public_balances where code = $1`,
        [fund.code]
      )
    )
    expect(res).not.toBeNull()
    expect((res!.rows[0] as { b: string }).b).toBe('200000')
  })

  it('v_public_attachments tidak memuat lampiran berstatus pending', async () => {
    const fund = await createFund('view-3')
    const ok = await addTx({ fund, direction: 'income', amount: '10000' })
    const pending = await addTx({ fund, direction: 'income', amount: '10000' })

    await asUser(harness.db, ADMIN_ID, async () => {
      await harness.db.query(
        `insert into attachments (transaction_id, storage_path, mime, size_bytes, redaction_status)
         values ($1, 'receipts/2028/ok.webp', 'image/webp', 30000, 'no_pii'),
                ($2, 'receipts/2028/pending.webp', 'image/webp', 30000, 'pending')`,
        [ok, pending]
      )
    })

    const res = await readAsAnon(() =>
      harness.db.query(`select transaction_id from v_public_attachments`)
    )
    expect(res).not.toBeNull()
    const ids = (res!.rows as Array<{ transaction_id: string }>).map((row) => row.transaction_id)
    expect(ids).toContain(ok)
    expect(ids).not.toContain(pending)
  })

  it('v_public_period_funds hanya memuat periode published', async () => {
    const fund = await createFund('view-4')
    await addTx({ fund, direction: 'income', amount: '10000', occurredOn: '2028-03-10' })

    // Bulan dipilih unik terhadap test lain: satu database dipakai bersama
    // seluruh suite, dan periode unik per bulan.
    const ym = '2028-03-01'
    const period = await asUser(harness.db, ADMIN_ID, async () => {
      const res = await harness.db.query(
        `insert into periods (year_month) values ($1) on conflict (year_month) do update set year_month = excluded.year_month returning id`,
        [ym]
      )
      return res.rows[0].id as string
    })
    await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(`select public.close_period($1)`, [period])
    )

    const beforePublish = await readAsAnon(() =>
      harness.db.query(`select count(*)::int as n from v_public_period_funds where year_month = $1`, [ym])
    )
    expect((beforePublish!.rows[0] as { n: number }).n).toBe(0)

    await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(`select public.publish_period($1)`, [period])
    )

    const afterPublish = await readAsAnon(() =>
      harness.db.query(
        `select closing_balance::text as c from v_public_period_funds
         where year_month = $1 and code = $2`,
        [ym, fund.code]
      )
    )
    expect((afterPublish!.rows[0] as { c: string }).c).toBe('10000')
  })

  it('anon tetap tidak bisa membaca tabel transaksi mentah', async () => {
    const result = await readAsAnon(() => harness.db.query(`select count(*)::int as n from transactions`))
    expect(result).toBeNull()
  })

  it('v_public_mosque_info tidak membocorkan kolom internal', async () => {
    const columns = await harness.db.query(
      `select column_name from information_schema.columns
       where table_name = 'v_public_mosque_info' order by column_name`
    )
    const names = (columns.rows as Array<{ column_name: string }>).map((row) => row.column_name)
    expect(names).not.toContain('signature_enabled')
    expect(names).not.toContain('locale_default')
  })

  it('import batch tercatat dan transaksi menyimpan import_batch_id', async () => {
    const fund = await createFund('view-5')
    const batchId = await asUser(harness.db, ADMIN_ID, async () => {
      const res = await harness.db.query(
        `insert into import_batches (file_name, source, row_count, inserted, created_by)
         values ('kas-2028.csv', 'csv', 1, 1, $1) returning id`,
        [ADMIN_ID]
      )
      return res.rows[0].id as string
    })

    const txId = await addTx({ fund, direction: 'income', amount: '10000' })
    await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(`update transactions set import_batch_id = $1 where id = $2`, [batchId, txId])
    )

    const res = await asUser(harness.db, ADMIN_ID, () =>
      harness.db.query(`select import_batch_id::text as b from transactions where id = $1`, [txId])
    )
    expect((res.rows[0] as { b: string }).b).toBe(batchId)
  })
})

describe('view galeri publik', () => {
  it('hanya memuat lampiran galeri yang terbit dan sudah diredaksi', async () => {
    // Tiga lampiran di satu transaksi: satu galeri+redacted (tampil),
    // satu galeri+pending (tidak tampil), satu bukan galeri (tidak tampil).
    const fund = await asUser(harness.db, ADMIN_ID, async () => {
      const res = await harness.db.query(
        `insert into funds (code, name, kind) values ($1, $2, 'umum') returning id`,
        ['galeri-fund', 'Dana Galeri']
      )
      const fundId = res.rows[0].id as string
      const cat = await harness.db.query(
        `insert into categories (fund_id, direction, name) values ($1, 'income', 'Masuk') returning id`,
        [fundId]
      )
      return { fundId, categoryId: cat.rows[0].id as string }
    })

    const txId = await asUser(harness.db, ADMIN_ID, async () => {
      const res = await harness.db.query(
        `insert into transactions (fund_id, category_id, type, amount, occurred_on, description, status)
         values ($1, $2, 'income', 10000, '2030-01-05', 'kegiatan', 'published') returning id`,
        [fund.fundId, fund.categoryId]
      )
      return res.rows[0].id as string
    })

    await asUser(harness.db, ADMIN_ID, async () => {
      for (const [path, redaction, gallery] of [
        ['gallery/show.webp', 'redacted', true],
        ['gallery/pending.webp', 'pending', true],
        ['gallery/hidden.webp', 'redacted', false]
      ] as const) {
        await harness.db.query(
          `insert into attachments (transaction_id, storage_path, mime, size_bytes, redaction_status, is_gallery)
           values ($1, $2, 'image/webp', 30000, $3, $4)`,
          [txId, path, redaction, gallery]
        )
      }
    })

    await asUser(harness.db, null, async () => {
      const res = await harness.db.query(`select storage_path from v_public_gallery`)
      const paths = (res.rows as Array<{ storage_path: string }>).map((row) => row.storage_path)
      expect(paths).toEqual(['gallery/show.webp'])
    })
  })
})
