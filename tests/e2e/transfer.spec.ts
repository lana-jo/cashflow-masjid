import { test, expect, type BrowserContext } from '@playwright/test'

/**
 * Transfer lewat UI: dua baris dengan transfer_id sama (B5), keluar dari
 * dana asal dan masuk ke dana tujuan, nominal identik. Endpoint sudah
 * punya test unit; test ini membuktikan modal benar-benar memanggilnya
 * dan hasilnya muncul di daftar.
 */

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD

test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD belum diisi')

test.describe.serial('transfer antar dana', () => {
  let sharedContext: BrowserContext

  test('login', async ({ browser }) => {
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

  test('catat transfer dan kedua kaki muncul di daftar', async () => {
    test.setTimeout(120_000)
    const page = await sharedContext.newPage()
    await page.goto('/admin/transactions')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1200)

    const marker = `transfer-uji-${Date.now()}`

    await page.getByRole('button', { name: 'Transfer', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Transfer antar dana' })
    await dialog.waitFor()

    // Dana asal dan tujuan berbeda; select kedua hanya berisi dana selain
    // dana asal, jadi tidak mungkin memilih dana yang sama.
    await dialog.getByPlaceholder(/50000/).fill('150000')
    await dialog.getByRole('textbox', { name: 'Keterangan' }).fill(marker)
    await dialog.getByRole('button', { name: 'Catat transfer' }).click()
    await expect(dialog).toBeHidden({ timeout: 20_000 })

    // Dua baris: Transfer Keluar dan Transfer Masuk dengan keterangan sama.
    const rows = page.locator('tbody tr', { hasText: marker })
    await expect(rows).toHaveCount(2, { timeout: 15_000 })
    const texts = await rows.allInnerTexts()
    const joined = texts.join(' ')
    expect(joined).toContain('Transfer Keluar')
    expect(joined).toContain('Transfer Masuk')
    // Nominal sama di kedua kaki, dalam format rupiah.
    for (const text of texts) {
      expect(text.replace(/\s+/g, ' ')).toContain('Rp 150.000')
    }
    await page.close()
  })

  test('selesai, context ditutup', async () => {
    await sharedContext.close()
  })
})
