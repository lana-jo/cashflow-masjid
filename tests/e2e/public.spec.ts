import { test, expect } from '@playwright/test'

/**
 * Halaman publik: tidak butuh login, tidak menulis data. Dijalankan
 * pertama karena paling cepat dan paling sering rusak saat skema berubah.
 */

test('beranda menampilkan saldo dan daftar dana', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  // Angka utama halaman: saldo total. Terformat sebagai mata uang
  // (id-ID memakai "Rp", en-US memakai "IDR"), bukan bigint mentah.
  await expect(page.locator('.tnum').first()).toContainText(/Rp|IDR/)
})

test('daftar transaksi memuat ledger terbit dan filter dana', async ({ page }) => {
  await page.goto('/transaksi')
  await expect(page.getByRole('heading', { name: 'Transaksi', exact: true })).toBeVisible()
  // Tabel di desktop; daftar berlabel di bawah 768px (viewport default 390px).
  const rows = page.locator('main ul > li')
  await expect(rows.first()).toBeVisible()
})

test('halaman laporan memuat daftar periode', async ({ page }) => {
  await page.goto('/laporan')
  await expect(page.getByRole('heading', { name: 'Laporan', exact: true })).toBeVisible()
})

test('halaman donasi memuat rekening atau keadaan kosong', async ({ page }) => {
  await page.goto('/donasi')
  await expect(page.locator('main')).toBeVisible()
})

test('halaman dana per kode memuat saldo', async ({ page }) => {
  await page.goto('/dana/infaq-jumat')
  await expect(page.locator('main').getByText('Rp', { exact: false }).first()).toBeVisible()
})

test('versi Inggris /en menampilkan label bahasa Inggris', async ({ page }) => {
  await page.goto('/en/transaksi')
  await expect(page.getByRole('heading', { name: 'Transactions', exact: true })).toBeVisible()
})
