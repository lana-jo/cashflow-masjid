import { test, expect } from '@playwright/test'

/**
 * Angka laporan publik harus sama dengan hitungan manual.
 *
 * Test ini adalah satu-satunya bukti mesin bahwa klaim inti aplikasi
 * ("laporan yang terbit cocok dengan kas") benar. Caranya:
 *   1. Buat transaksi baru lewat API admin di bulan yang belum dipakai.
 *   2. Hitung sendiri dari daftar transaksi admin: masuk, keluar, saldo.
 *   3. Tutup buku bulan itu lewat API, sehingga snapshot dibuat database.
 *   4. Baca laporan publik dan bandingkan angka per dana dengan hitungan
 *      langkah 2, dan dengan daftar transaksi mentah.
 *
 * Bila snapshot dan hitungan manual berbeda, salah satunya cacat dan test
 * gagal dengan angka sebenarnya, bukan sekadar "tidak sama".
 */

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD

test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD belum diisi')

test('laporan publik cocok dengan hitungan manual setelah tutup buku', async ({ browser }) => {
  test.setTimeout(240_000)
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()

  await page.goto('/admin/login')
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1200)
  await page.getByRole('textbox', { name: 'Email' }).fill(ADMIN_EMAIL!)
  await page.getByRole('textbox', { name: 'Kata sandi' }).fill(ADMIN_PASSWORD!)
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await page.waitForURL('**/admin')

  // Bulan unik per run. Test ini menutup dan menerbitkan periode, dan B3
  // sesudahnya mengunci transaksi di bulan itu untuk selamanya; memakai
  // bulan tetap berarti run kedua gagal atau berebut data. 96 slot
  // (2032-2039 x 12 bulan) dari detik epoch memberi bulan berbeda untuk
  // setiap run dalam rentang beberapa menit.
  const slot = Math.floor(Date.now() / 1000) % 96
  const targetMonth = `${2032 + Math.floor(slot / 12)}-${String((slot % 12) + 1).padStart(2, '0')}`
  const day = (n: number) => `${targetMonth}-${String(n).padStart(2, '0')}`

  // Katalog dana dan kategori untuk memilih pasangan yang sah.
  const catalog = await page.evaluate(async () => {
    return await $fetch('/api/admin/funds') as {
      funds: Array<{ id: string, code: string, name: string, kind: string }>
      categories: Array<{ id: string, fund_id: string, direction: 'income' | 'expense', name: string }>
    }
  })

  // Dana umum/infaq (bukan zakat: zakat tidak boleh punya pengeluaran
  // manual, B4) dengan kategori masuk dan keluar.
  const fund = catalog.funds.find((candidate) => candidate.kind !== 'zakat')
  expect(fund, 'butuh minimal satu dana non-zakat').toBeTruthy()

  const incomeCategory = catalog.categories.find(
    (category) => category.fund_id === fund!.id && category.direction === 'income'
  )
  const expenseCategory = catalog.categories.find(
    (category) => category.fund_id === fund!.id && category.direction === 'expense'
  )
  expect(incomeCategory, 'dana harus punya kategori pemasukan').toBeTruthy()
  expect(expenseCategory, 'dana harus punya kategori pengeluaran').toBeTruthy()

  // Angka yang sengaja dibuat tidak bulat, supaya salah baca satuan
  // (ribu vs rupiah) langsung terlihat.
  const incomes = ['137500', '82500', '64000']
  const expenses = ['45000']

  const created = await page.evaluate(async ({ fundId, incomeCatId, expenseCatId, days, incomesIn, expensesIn }) => {
    const ids: string[] = []
    for (let i = 0; i < incomesIn.length; i++) {
      const res = await $fetch(`/api/admin/transactions`, {
        method: 'POST',
        body: {
          fundId,
          categoryId: incomeCatId,
          type: 'income',
          amount: incomesIn[i],
          occurredOn: days[i],
          description: `verifikasi laporan masuk ${i + 1}`,
          status: 'published'
        }
      }) as { id: string }
      ids.push(res.id)
    }
    for (let i = 0; i < expensesIn.length; i++) {
      const res = await $fetch(`/api/admin/transactions`, {
        method: 'POST',
        body: {
          fundId,
          categoryId: expenseCatId,
          type: 'expense',
          amount: expensesIn[i],
          occurredOn: days[0],
          description: `verifikasi laporan keluar ${i + 1}`,
          status: 'published'
        }
      }) as { id: string }
      ids.push(res.id)
    }
    return ids
  }, {
    fundId: fund!.id,
    incomeCatId: incomeCategory!.id,
    expenseCatId: expenseCategory!.id,
    days: [day(5), day(6), day(7)],
    incomesIn: incomes,
    expensesIn: expenses
  })
  expect(created).toHaveLength(incomes.length + expenses.length)

  // Hitung manual dari daftar transaksi admin: satu-satunya sumber lain
  // selain snapshot. Ini menangkap bug "snapshot dibuat dari query
  // berbeda" yang tidak terlihat bila kita hanya membandingkan halaman
  // dengan dirinya sendiri.
  const manual = await page.evaluate(async (month) => {
    const list = await $fetch('/api/admin/transactions', { query: { limit: 200 } }) as { transactions: Array<{
      type: string, amount: string, occurred_on: string, status: string,
      fund: { code: string } | null
    }> }
    const inMonth = list.transactions.filter((row) => row.occurred_on.startsWith(month) && row.status === 'published')

    const byFund = new Map<string, { income: bigint, expense: bigint, count: number }>()
    for (const row of inMonth) {
      const code = row.fund?.code ?? '?'
      const current = byFund.get(code) ?? { income: 0n, expense: 0n, count: 0 }
      const amount = BigInt(row.amount)
      if (row.type === 'income') current.income += amount
      else if (row.type === 'expense') current.expense += amount
      current.count += 1
      byFund.set(code, current)
    }

    return {
      perFund: Object.fromEntries(
        [...byFund.entries()].map(([code, value]) => [code, {
          income: value.income.toString(),
          expense: value.expense.toString(),
          count: value.count
        }])
      )
    }
  }, targetMonth)

  // Tutup buku: snapshot dibuat database, bukan aplikasi. Lalu terbitkan:
  // view publik hanya memuat periode `published`, jadi laporan tidak
  // terlihat sebelum langkah kedua ini.
  const closeResult = await page.evaluate(async (month) => {
    try {
      await $fetch(`/api/admin/periods/close`, { method: 'POST', body: { yearMonth: month } })
      await $fetch(`/api/admin/periods/publish`, { method: 'POST', body: { yearMonth: month } })
      return { ok: true as const }
    } catch (error) {
      const data = (error as { data?: { statusMessage?: string } }).data
      return { ok: false as const, message: data?.statusMessage ?? String(error) }
    }
  }, targetMonth)
  expect(closeResult.ok, `tutup buku/publikasi gagal: ${closeResult.ok ? '' : closeResult.message}`).toBe(true)

  // Laporan publik bulan itu.
  const report = await page.evaluate(async (month) => {
    return await $fetch(`/api/public/report?month=${month}`) as {
      funds: Array<{
        code: string
        opening_balance: string
        total_income: string
        total_expense: string
        closing_balance: string
      }>
    }
  }, targetMonth)

  const reportFund = report.funds.find((row) => row.code === fund!.code)
  expect(reportFund, `dana ${fund!.code} harus ada di laporan`).toBeTruthy()

  const manualFund = manual.perFund[fund!.code]
  expect(manualFund, `dana ${fund!.code} harus punya transaksi bulan ini`).toBeTruthy()

  // Inti test: tiga angka harus sama persis. Dibandingkan sebagai string
  // karena Supabase mengirim kolom bigint sebagai JSON number (284000),
  // sedangkan hitungan manual memakai BigInt string ("284000"). Angkanya
  // identik, tipenya berbeda; normalisasi ke string mencegah
  // false-negative yang menyamar sebagai bug laporan.
  expect(String(reportFund!.total_income), 'total pemasukan laporan vs hitung manual')
    .toBe(String(manualFund!.income))
  expect(String(reportFund!.total_expense), 'total pengeluaran laporan vs hitung manual')
    .toBe(String(manualFund!.expense))

  // Aritmetika saldo: awal + masuk - keluar = akhir.
  const opening = BigInt(String(reportFund!.opening_balance))
  const incomeSum = BigInt(String(reportFund!.total_income))
  const expenseSum = BigInt(String(reportFund!.total_expense))
  const closing = BigInt(String(reportFund!.closing_balance))
  expect(opening + incomeSum - expenseSum, 'saldo akhir harus = awal + masuk - keluar').toBe(closing)

  // Dan angkanya memang angka yang kita masukkan, bukan kebetulan nol.
  const expectedIncome = incomes.reduce((sum, value) => sum + BigInt(value), 0n)
  const expectedExpense = expenses.reduce((sum, value) => sum + BigInt(value), 0n)
  expect(incomeSum).toBe(expectedIncome)
  expect(expenseSum).toBe(expectedExpense)

  // Halaman publik menampilkan angka yang sama, diformat.
  await page.goto('/laporan/' + targetMonth)
  await page.waitForLoadState('domcontentloaded')
  await page.waitForTimeout(1500)
  const mainText = await page.locator('main').innerText()
  const formattedIncome = new Intl.NumberFormat('id-ID', {
    style: 'currency', currency: 'IDR', maximumFractionDigits: 0
  }).format(Number(expectedIncome))
  expect(mainText.replace(/\s+/g, ' ')).toContain(formattedIncome.replace(/\s+/g, ' '))

  await context.close()
})
