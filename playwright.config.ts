import { defineConfig } from '@playwright/test'

/**
 * E2E untuk alur inti. Browser memakai Chrome for Testing yang sudah
 * terpasang di ~/.cache/ms-playwright (bawaan Playwright 1.65), jadi
 * `playwright install` tidak perlu dijalankan lagi.
 *
 * Server dev dijalankan terpisah (`pnpm dev`, port 3000). Test tidak
 * memakai webServer otomatis supaya tidak menyalakan dua server pada
 * port yang sama; bila server belum jalan, semua test gagal dengan
 * koneksi ditolak dan itu pesan yang benar.
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://localhost:3000',
    // Chrome for Testing terpasang di cache Playwright; channel default
    // memakai binary itu tanpa unduhan ulang.
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH
        ?? `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`
    },
    viewport: { width: 390, height: 800 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } }
  ]
})
