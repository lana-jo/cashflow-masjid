import { test, expect } from '@playwright/test'

/**
 * Hidrasi produksi bergantung pada `script-src 'unsafe-inline'`.
 *
 * Kejadian 2026-12-05: CSP produksi dibuat lebih ketat (`script-src
 * 'self'`) untuk alasan keamanan, dan itu mematikan login sepenuhnya di
 * build produksi: Nuxt mengirim payload hidrasi sebagai script inline,
 * CSP memblokirnya, Vue tidak pernah hidrasi, dan tombol Masuk tidak
 * memicu request apa pun. Di dev tidak terlihat karena cabang dev memang
 * memakai 'unsafe-inline'.
 *
 * Test ini mengunci perilakunya. Bila suatu hari CSP dipersempit, test
 * ini gagal dan menunjuk sebabnya, bukan membiarkan login mati diam-diam
 * di produksi.
 *
 * Dua arah dibuktikan: (1) tanpa 'unsafe-inline' hidrasi gagal dan tidak
 * ada request; (2) dengan 'unsafe-inline' hidrasi jalan dan form
 * mengirim request. Butuh server produksi (`pnpm build && pnpm preview`)
 * di E2E_BASE_URL_PRODUCTION; dilewati bila kosong.
 */

const PRODUCTION_URL = process.env.E2E_BASE_URL_PRODUCTION

test.skip(!PRODUCTION_URL, 'E2E_BASE_URL_PRODUCTION belum diisi (butuh pnpm build && pnpm preview)')

test('CSP ketat mematikan hidrasi: bukti mengapa unsafe-inline wajib', async ({ page }) => {
  await page.route('**/admin/login', async (route) => {
    const response = await route.fetch()
    const strict = (value: string) => value.replace(/ 'unsafe-inline'/g, '')
    const body = strict(await response.text())
    await route.fulfill({
      response,
      body,
      headers: {
        ...response.headers(),
        'content-security-policy': strict(response.headers()['content-security-policy'] ?? '')
      }
    })
  })

  await page.goto(`${PRODUCTION_URL}/admin/login`)
  await page.waitForTimeout(2500)

  const hydrated = await page.evaluate(() => Boolean(
    (document.querySelector('#__nuxt') as unknown as { __vue_app__?: unknown } | null)?.__vue_app__
  ))
  expect(hydrated, 'tanpa unsafe-inline, Vue TIDAK boleh hidrasi').toBe(false)

  const posts: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url())
  })
  await page.getByRole('textbox', { name: 'Email' }).fill('x@example.com')
  await page.getByRole('textbox', { name: 'Kata sandi' }).fill('x')
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await page.waitForTimeout(2000)
  expect(posts, 'tanpa hidrasi, tidak ada request yang boleh terkirim').toHaveLength(0)
})

test('CSP yang berlaku menghidrasi dan form mengirim request', async ({ page }) => {
  await page.goto(`${PRODUCTION_URL}/admin/login`)
  await page.waitForTimeout(2500)

  const hydrated = await page.evaluate(() => Boolean(
    (document.querySelector('#__nuxt') as unknown as { __vue_app__?: unknown } | null)?.__vue_app__
  ))
  expect(hydrated, 'dengan CSP yang berlaku, Vue harus hidrasi').toBe(true)

  const posts: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url())
  })
  // Kredensial sengaja salah: yang diuji request terkirim, bukan login
  // berhasil.
  await page.getByRole('textbox', { name: 'Email' }).fill('x@example.com')
  await page.getByRole('textbox', { name: 'Kata sandi' }).fill('x')
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await page.waitForTimeout(2500)
  expect(posts.length, 'form harus mengirim request').toBeGreaterThan(0)
})
