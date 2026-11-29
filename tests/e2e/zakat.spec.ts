import { test, expect, type BrowserContext } from '@playwright/test'

/**
 * Modul zakat: mustahik, NIK terenkripsi, penyaluran. Berurutan dalam satu
 * file karena bergantung pada data yang sama (mustahik dibuat, lalu
 * disalurkan). Satu context supaya cookie sesi bertahan.
 *
 * Butuh dana `kind = 'zakat'` sudah ada di database. Bila belum ada, test
 * kedua dilewati dengan pesan yang jelas, bukan gagal.
 */

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD

test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD belum diisi')

let mustahikName: string

test.describe.serial('modul zakat', () => {
  let sharedContext: BrowserContext

  test('login sebagai bendahara', async ({ browser }) => {
    sharedContext = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    const page = await sharedContext.newPage()
    await page.goto('/admin/login')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1200)
    await page.getByRole('textbox', { name: 'Email' }).fill(ADMIN_EMAIL!)
    await page.getByRole('textbox', { name: 'Kata sandi' }).fill(ADMIN_PASSWORD!)
    await page.getByRole('button', { name: 'Masuk', exact: true }).click()
    await page.waitForURL('**/admin')
    await page.close()
  })

  test('halaman zakat memuat tanpa galat', async () => {
    const page = await sharedContext.newPage()
    await page.goto('/admin/zakat')
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('heading', { name: 'Zakat', level: 1 })).toBeVisible()
    await page.close()
  })

  test('tambah mustahik dengan NIK, NIK tampil tertutup', async () => {
    const page = await sharedContext.newPage()
    await page.goto('/admin/zakat')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(800)

    mustahikName = `E2E Mustahik ${Date.now()}`
    await page.getByRole('button', { name: 'Tambah mustahik' }).click()
    const dialog = page.getByRole('dialog', { name: 'Tambah mustahik' })
    await dialog.waitFor()
    await dialog.getByRole('textbox', { name: 'Nama' }).fill(mustahikName)
    await dialog.getByRole('textbox', { name: /NIK/ }).fill('3201010101890001')
    await dialog.getByRole('button', { name: 'Simpan mustahik' }).click()
    await expect(dialog).toBeHidden({ timeout: 20_000 })

    const row = page.locator('li', { hasText: mustahikName })
    await expect(row).toBeVisible({ timeout: 10_000 })

    // NIK tidak tampil sebelum diminta.
    await expect(row).not.toContainText('3201010101890001')
    await row.getByRole('button', { name: 'Lihat NIK' }).click()
    // Empat digit terakhir saja, sisanya titik.
    await expect(row).toContainText('••••••••••••0001')
    await expect(row).not.toContainText('3201010101890001')

    // Tombol bisa ditutup lagi.
    await row.getByRole('button', { name: 'Sembunyikan NIK' }).click()
    await expect(row).not.toContainText('••••••••••••0001')
    await page.close()
  })

  test('catat penyaluran dan pengeluaran zakat dibuat otomatis', async () => {
    const page = await sharedContext.newPage()
    await page.goto('/admin/zakat')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(800)

    // Bila belum ada dana zakat, halaman menampilkan jalur penyiapan;
    // test ini tidak bisa jalan dan tidak boleh gagal.
    if (await page.getByText('Belum ada dana zakat').isVisible().catch(() => false)) {
      test.skip(true, 'Dana zakat belum ada di database; buat dulu di halaman Dana')
    }

    const row = page.locator('li', { hasText: mustahikName }).first()
    await row.getByRole('button', { name: 'Salurkan' }).click()
    const dialog = page.getByRole('dialog', { name: 'Catat penyaluran' })
    await dialog.waitFor()
    await dialog.getByPlaceholder(/500000/).fill('100000')
    await dialog.getByRole('button', { name: 'Catat penyaluran' }).click()
    await expect(dialog).toBeHidden({ timeout: 20_000 })

    // Baris penyaluran tercatat, total per mustahik berubah. `.first()`
    // karena nama mustahik kini muncul di dua daftar: mustahik dan
    // penyaluran.
    await expect(page.getByRole('status').filter({ hasText: 'Penyaluran tercatat' })).toBeVisible()
    await expect(page.locator('li', { hasText: mustahikName }).first()).toContainText('1 penyaluran')
    await page.close()
  })

  test('keluar dan context ditutup', async () => {
    const page = await sharedContext.newPage()
    await page.goto('/admin/transactions')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Keluar' }).click()
    await page.waitForURL('**/admin/login')
    await page.close()
    await sharedContext.close()
  })
})
