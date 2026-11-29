import { test, expect } from '@playwright/test'
import { fileURLToPath } from 'node:url'

/**
 * Galeri: foto bukti tidak boleh masuk galeri tanpa sengaja, dan foto yang
 * ditandai galeri baru tampil setelah transaksinya terbit. Berurutan dalam
 * satu test karena langkahnya saling bergantung.
 */

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD

test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD belum diisi')

test('galeri: tandai, terbit, tampil publik', async ({ browser }) => {
  test.setTimeout(180_000)
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()

  await page.goto('/admin/login')
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1200)
  await page.getByRole('textbox', { name: 'Email' }).fill(ADMIN_EMAIL!)
  await page.getByRole('textbox', { name: 'Kata sandi' }).fill(ADMIN_PASSWORD!)
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await page.waitForURL('**/admin')

  await page.goto('/admin/transactions')
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1200)

  // Transaksi baru untuk menampung foto galeri.
  await page.getByRole('button', { name: 'Tambah transaksi' }).click()
  const addDialog = page.getByRole('dialog', { name: 'Tambah transaksi' })
  await addDialog.waitFor()
  await addDialog.getByPlaceholder(/50000/).fill('1000')
  const description = `galeri-${Date.now()}`
  await addDialog.getByRole('textbox', { name: /Keterangan/ }).fill(description)
  await addDialog.getByRole('button', { name: 'Simpan transaksi', exact: true }).click()
  await expect(addDialog).toBeHidden({ timeout: 20_000 })
  await page.waitForTimeout(1200)

  const row = page.getByRole('row', { name: new RegExp(description) })
  await row.getByRole('button', { name: /Bukti/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Bukti transaksi' })
  await dialog.waitFor()

  await dialog.locator('input[type="file"]').setInputFiles(
    fileURLToPath(new URL('./fixtures/receipt.png', import.meta.url))
  )
  await expect(dialog.getByText('belum diblur, tidak terbit')).toBeVisible({ timeout: 20_000 })

  await dialog.getByRole('button', { name: 'Tampilkan di galeri' }).click()
  await expect(dialog.getByRole('button', { name: 'Keluarkan dari galeri' })).toBeVisible({ timeout: 10_000 })

  // Tandai tanpa data pribadi supaya redaksi selesai.
  await dialog.getByRole('button', { name: 'Blur' }).click()
  const editor = page.getByRole('dialog', { name: 'Edit redaksi lampiran' })
  await editor.waitFor()
  await editor.getByRole('button', { name: 'Tanpa data pribadi, izinkan terbit' }).click()
  await expect(editor).toBeHidden({ timeout: 20_000 })

  // Sebelum transaksi terbit, foto ini belum ada di galeri publik.
  // Dibandingkan dengan jumlah sebelum, bukan diasumsikan nol, karena
  // database dev bisa sudah berisi foto galeri dari transaksi lain.
  const before = await (await page.request.get('/api/public/gallery')).json()
  const beforeCount = before.items.length as number

  await page.getByRole('row', { name: new RegExp(description) })
    .getByRole('button', { name: 'Terbitkan' })
    .click()
  await expect(page.getByRole('row', { name: new RegExp(description) })).toContainText('published', { timeout: 15_000 })

  // Sesudah terbit, tepat satu foto bertambah.
  await page.goto('/galeri')
  await page.waitForLoadState('domcontentloaded')
  const after = await (await page.request.get('/api/public/gallery')).json()
  expect(after.items.length).toBe(beforeCount + 1)
  await expect(page.locator('main img').first()).toBeVisible()

  await context.close()
})
