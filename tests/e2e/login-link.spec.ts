import { test, expect } from '@playwright/test'

/**
 * Link praktis dengan kredensial di query harus masuk otomatis dan
 * membersihkan URL sebelum mata pengguna sempat membacanya. Dijalankan
 * terhadap preview build produksi (port 3100) dengan akun dev nyata.
 */

const BASE = process.env.E2E_PREVIEW_BASE_URL ?? 'http://localhost:3100'
const EMAIL = process.env.E2E_ADMIN_EMAIL
const PASSWORD = process.env.E2E_ADMIN_PASSWORD

test.skip(!EMAIL || !PASSWORD, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD belum diisi')

test('link kredensial: auto-login dan URL dibersihkan', async ({ page }) => {
  const url = `${BASE}/admin/login?email=${encodeURIComponent(EMAIL!)}&password=${encodeURIComponent(PASSWORD!)}`
  await page.goto(url)
  // Auto-login sudah berjalan saat hidrasi; tunggu dasbor.
  await page.waitForURL('**/admin', { timeout: 15_000 })
  // URL address bar tidak lagi memuat email maupun password.
  const finalUrl = page.url()
  expect(finalUrl).not.toContain(EMAIL!)
  expect(finalUrl).not.toContain(PASSWORD!)
  expect(finalUrl).toBe(`${BASE}/admin`)
  // Sesi benar-benar sah: dasbor termuat.
  await expect(page.getByRole('heading', { name: 'Dasbor', level: 1 })).toBeVisible({ timeout: 15_000 })
})

test('login manual tanpa query tetap jalan', async ({ page }) => {
  await page.goto(`${BASE}/admin/login`)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1200)
  await page.getByRole('textbox', { name: 'Email' }).fill(EMAIL!)
  await page.getByRole('textbox', { name: 'Kata sandi' }).fill(PASSWORD!)
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await page.waitForURL('**/admin', { timeout: 15_000 })
  await expect(page.getByRole('heading', { name: 'Dasbor', level: 1 })).toBeVisible({ timeout: 15_000 })
})

test('query parsial (hanya email) tidak memicu auto-login', async ({ page }) => {
  await page.goto(`${BASE}/admin/login?email=${encodeURIComponent(EMAIL!)}`)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1500)
  // Form tetap kosong, tidak ada navigasi ke dasbor.
  expect(page.url()).toContain('/admin/login')
  await expect(page.getByRole('textbox', { name: 'Email' })).toHaveValue('')
})
