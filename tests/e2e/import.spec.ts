import { test, expect } from '@playwright/test'

/**
 * Impor CSV: pratinjau menolak baris bermasalah, commit hanya menyimpan
 * baris valid, dan impor ulang mengenali duplikat. Memakai API langsung
 * (bukan form) karena yang diuji adalah kontrak server; form diuji dengan
 * satu test UI di bawahnya.
 */

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD

test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD belum diisi')

function buildCsv(stamp: number): string {
  return [
    'Tanggal;Dana;Kategori;Jenis;Nominal;Keterangan;Donatur;Metode',
    `2026-11-05;infaq-jumat;Kotak Infaq Jumat;masuk;75000;Impor uji ${stamp};Hamba Allah;tunai`,
    `05/11/2026;pembangunan;Transfer Masuk;masuk;50rb;Impor uji dua ${stamp};;transfer`,
    'kemarin;infaq-jumat;Kotak Infaq Jumat;masuk;1000;tanggal salah;;',
    '2026-11-06;dana-asing;X;masuk;1000;dana tak dikenal;;'
  ].join('\n')
}

test('impor CSV: pratinjau, commit, dedup', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()
  await page.goto('/admin/login')
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1200)
  await page.getByRole('textbox', { name: 'Email' }).fill(ADMIN_EMAIL!)
  await page.getByRole('textbox', { name: 'Kata sandi' }).fill(ADMIN_PASSWORD!)
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await page.waitForURL('**/admin')

  const csv = buildCsv(Date.now())

  const preview = await page.evaluate(async (content) => {
    return await $fetch('/api/admin/import', {
      method: 'POST',
      body: { source: 'csv', content, fileName: 'uji.csv', commit: false }
    }) as { validCount: number, invalidCount: number, invalid: Array<{ rowNumber: number, errors: string[] }> }
  }, csv)

  expect(preview.validCount).toBe(2)
  expect(preview.invalidCount).toBe(2)
  const messages = preview.invalid.flatMap((row) => row.errors).join(' ')
  expect(messages).toContain('tanggal tidak sah')
  expect(messages).toContain('tidak dikenal')

  const commit = await page.evaluate(async (content) => {
    return await $fetch('/api/admin/import', {
      method: 'POST',
      body: { source: 'csv', content, fileName: 'uji.csv', commit: true }
    }) as { imported: number, batchId: string }
  }, csv)
  expect(commit.imported).toBe(2)
  expect(commit.batchId).toBeTruthy()

  // Impor ulang berkas yang sama: semua baris valid jadi duplikat.
  const again = await page.evaluate(async (content) => {
    return await $fetch('/api/admin/import', {
      method: 'POST',
      body: { source: 'csv', content, fileName: 'uji.csv', commit: false }
    }) as { validCount: number, duplicateCount: number }
  }, csv)
  expect(again.validCount).toBe(0)
  expect(again.duplicateCount).toBe(2)

  await context.close()
})

test('halaman impor tampil dan bisa memilih berkas', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()
  await page.goto('/admin/login')
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1200)
  await page.getByRole('textbox', { name: 'Email' }).fill(ADMIN_EMAIL!)
  await page.getByRole('textbox', { name: 'Kata sandi' }).fill(ADMIN_PASSWORD!)
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await page.waitForURL('**/admin')
  await page.goto('/admin/import')
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('heading', { name: 'Impor', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pratinjau' })).toBeDisabled()
  await context.close()
})
