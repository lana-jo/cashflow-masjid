import { test, expect } from '@playwright/test'

/**
 * Link praktis dengan kredensial di query harus masuk otomatis tanpa
 * kredensial itu pernah tercetak di HTML manapun. Middleware server
 * melakukan login dan redirect ke /admin, jadi browser tidak pernah
 * menerima halaman berisi kredensial. Dijalankan terhadap preview build
 * produksi (port 3100) dengan akun dev nyata.
 */

const BASE = process.env.E2E_PREVIEW_BASE_URL ?? 'http://localhost:3100'
const EMAIL = process.env.E2E_ADMIN_EMAIL
const PASSWORD = process.env.E2E_ADMIN_PASSWORD

test.skip(!EMAIL || !PASSWORD, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD belum diisi')

test('link kredensial: auto-login, URL bersih, HTML bebas kredensial', async ({ page }) => {
  const renderedBodies: string[] = []
  page.on('response', async (res) => {
    if (res.url().includes('/admin/login') && res.status() === 200) {
      renderedBodies.push(await res.text().catch(() => ''))
    }
  })

  const url = `${BASE}/admin/login?email=${encodeURIComponent(EMAIL!)}&password=${encodeURIComponent(PASSWORD!)}`
  await page.goto(url)
  await page.waitForURL('**/admin', { timeout: 15_000 })

  // URL address bar bersih.
  expect(page.url()).toBe(`${BASE}/admin`)
  // Sesi benar-benar sah: dasbor termuat.
  await expect(page.getByRole('heading', { name: 'Dasbor', level: 1 })).toBeVisible({ timeout: 15_000 })
  // Halaman login tidak pernah dirender untuk link kredensial: middleware
  // me-redirect (302) sebelum renderer menyerialisasikan query ke payload.
  // Bila ada HTML 200 yang memuat kredensial, test ini gagal.
  for (const body of renderedBodies) {
    expect(body).not.toContain(EMAIL!)
    expect(body).not.toContain(PASSWORD!)
  }
})

test('SSR langsung tanpa browser: body tidak memuat kredensial', async ({ request }) => {
  const url = `${BASE}/admin/login?email=${encodeURIComponent(EMAIL!)}&password=${encodeURIComponent(PASSWORD!)}`
  // maxRedirects 0: kita ingin melihat respons pertama, yaitu redirect.
  const res = await request.get(url, { maxRedirects: 0 })
  expect(res.status()).toBe(302)
  expect(res.headers()['location']).toBe('/admin')
  const body = await res.text()
  expect(body).not.toContain(EMAIL!)
  expect(body).not.toContain(PASSWORD!)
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

test('query parsial (hanya email) tidak memicu login', async ({ page }) => {
  await page.goto(`${BASE}/admin/login?email=${encodeURIComponent(EMAIL!)}`)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1500)
  // Middleware hanya memproses query lengkap; sisanya tampil di form.
  expect(page.url()).toContain('/admin/login')
  await expect(page.getByRole('textbox', { name: 'Email' })).toHaveValue('')
})

const leakVariants: Array<{ name: string, path: string }> = [
  { name: 'prefix locale /en', path: '/en/admin/login' },
  { name: 'trailing slash', path: '/admin/login/' },
  { name: 'huruf besar', path: '/Admin/Login' },
  { name: 'huruf besar semua', path: '/ADMIN/LOGIN' },
  { name: 'email tidak valid', path: '/admin/login' },
  { name: 'parameter duplikat', path: '/admin/login' },
  { name: 'email kosong', path: '/admin/login' }
]

for (const variant of leakVariants) {
  test(`varian bocor: ${variant.name} tidak merender kredensial`, async ({ request }) => {
    // Setiap varian ini pernah lolos ke renderer dan mencetak kredensial
    // di payload hidrasi (review keamanan 2026-12-05). Sekarang semua
    // harus dialihkan, dan body 302 tidak memuat kredensial.
    let target: string
    switch (variant.name) {
      case 'email tidak valid':
        target = `${variant.path}?email=notanemail&password=${encodeURIComponent(PASSWORD!)}`
        break
      case 'parameter duplikat':
        target = `${variant.path}?email=a%40b.co&password=p&email=c%40h.com`
        break
      case 'email kosong':
        target = `${variant.path}?email=&password=${encodeURIComponent(PASSWORD!)}`
        break
      default:
        target = `${variant.path}?email=${encodeURIComponent(EMAIL!)}&password=${encodeURIComponent(PASSWORD!)}`
    }
    const res = await request.get(`${BASE}${target}`, { maxRedirects: 0 })
    expect(res.status(), `${variant.name} harus dialihkan, bukan dirender`).toBe(302)
    const body = await res.text()
    expect(body, `${variant.name} mencetak email di body`).not.toContain(EMAIL!)
    expect(body, `${variant.name} mencetak password di body`).not.toContain(PASSWORD!)
  })
}

test('POST dengan kredensial di query tidak memicu login', async ({ request }) => {
  // Login CSRF: situs lain bisa memaksa POST berisi kredensial penyerang.
  // Middleware hanya menangani GET/HEAD.
  const res = await request.post(`${BASE}/admin/login?email=${encodeURIComponent(EMAIL!)}&password=${encodeURIComponent(PASSWORD!)}`, { maxRedirects: 0 })
  expect(res.status()).not.toBe(302)
  const body = await res.text()
  expect(body).not.toContain(PASSWORD!)
})
