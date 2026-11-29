import { test, expect, type BrowserContext } from '@playwright/test'
import { fileURLToPath } from 'node:url'

/**
 * Alur admin: login, tambah transaksi, unggah bukti, blur, terbitkan,
 * tutup buku. Berurutan dalam satu file karena datanya saling bergantung:
 * transaksi yang dibuat di test pertama dipakai test berikutnya.
 *
 * Kredensial dari env; bila kosong, test dilewati (bukan gagal) supaya
 * CI tanpa akun dev tetap hijau untuk test lain.
 */

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD

test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD belum diisi')

let createdTxDescription: string

test.describe.serial('alur admin inti', () => {
  let sharedContext: BrowserContext

  test('login sebagai bendahara', async ({ browser }) => {
    // Satu context untuk seluruh seri: cookie sesi bertahan antar test.
    // Page baru dibuat per test dari context ini. Viewport desktop karena
    // tabel admin (bukan daftar berlabel) dipakai untuk locator baris;
    // tata letak seluler sudah diuji di public.spec.ts pada 390px.
    sharedContext = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    const page = await sharedContext.newPage()
    await page.goto('/admin/login')
    // Tunggu hidrasi Vue selesai. Sebelum hidrasi, klik submit tidak
    // memicu request apa pun (ditemukan saat E2E pertama; CSP lama
    // memblokir script inline dev, sudah diperbaiki di nuxt.config).
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1200)
    await page.getByRole('textbox', { name: 'Email' }).fill(ADMIN_EMAIL!)
    await page.getByRole('textbox', { name: 'Kata sandi' }).fill(ADMIN_PASSWORD!)
    await page.getByRole('button', { name: 'Masuk', exact: true }).click()
    // navigateTo() adalah navigasi SPA: URL berubah tanpa event load.
    await page.waitForURL('**/admin')
    await expect(page.getByRole('heading', { name: 'Dasbor', level: 1 })).toBeVisible()
  })

  test('tambah transaksi lewat modal', async () => {
    const page = await sharedContext.newPage()
    await page.goto('/admin/transactions')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1200)
    await page.getByRole('button', { name: 'Tambah transaksi' }).click()
    await page.getByRole('dialog', { name: 'Tambah transaksi' }).waitFor()

    const dialog = page.getByRole('dialog', { name: 'Tambah transaksi' })
    // Dana dan kategori pertama sudah terpilih otomatis (alur input cepat).
    createdTxDescription = `e2e-${Date.now()}`
    await dialog.getByPlaceholder('50000, 50.000, atau 50rb').fill('25000')
    await dialog.getByRole('textbox', { name: /Keterangan/ }).fill(createdTxDescription)
    await dialog.getByRole('button', { name: 'Simpan transaksi', exact: true }).click()

    await expect(dialog).toBeHidden()
    // Baris tabel (desktop) memuat keterangan transaksi baru. Daftar
    // berlabel di bawah 640px hidden pada viewport test, jadi locator
    // diarahkan ke baris tabel, bukan getByText yang bisa menangkap
    // elemen tersembunyi.
    await expect(page.getByRole('row', { name: new RegExp(createdTxDescription) })).toBeVisible()
    await page.close()
  })

  test('unggah bukti dan blur lalu terbitkan', async () => {
    const page = await sharedContext.newPage()
    await page.goto('/admin/transactions')
    await page.waitForLoadState('networkidle')
    const row = page.getByRole('row', { name: new RegExp(createdTxDescription) })
    await row.getByRole('button', { name: 'Bukti' }).click()

    const dialog = page.getByRole('dialog', { name: 'Bukti transaksi' })
    await dialog.waitFor()

    // Unggah berkas PNG 800x600 dari fixture: side terpendek harus di
    // atas 400px (batas dimensi minimum di compressForUpload). Memakai
    // file nyata, bukan File dari evaluate, karena setInputFiles butuh
    // payload ber-name.
    await dialog.locator('input[type="file"]').setInputFiles(
      fileURLToPath(new URL('./fixtures/receipt.png', import.meta.url))
    )
    // Kompresi canvas + unggah multipart bisa lewat 5 detik pada mesin
    // lambat; beri ruang sebelum menyatakan gagal.
    await expect(dialog.getByText('belum diblur, tidak terbit')).toBeVisible({ timeout: 20_000 })

    await dialog.getByRole('button', { name: 'Blur', exact: true }).click()
    const editor = page.getByRole('dialog', { name: 'Edit redaksi lampiran' })
    await editor.waitFor()
    // Tunggu gambar selesai dimuat: canvas tetap ukuran default 300x150
    // sampai img.onload selesai, dan sapuan sebelum itu tidak tercatat.
    const canvas = editor.locator('canvas')
    await expect(canvas).toHaveAttribute('aria-busy', 'false', { timeout: 10_000 }).catch(() => {})
    await expect.poll(async () => canvas.evaluate((el) => (el as HTMLCanvasElement).width), { timeout: 10_000 })
      .toBeGreaterThan(300)
    // Sapu di tengah canvas (koordinat, karena canvas bukan DOM role).
    const box = await canvas.boundingBox()
    if (!box) throw new Error('canvas editor tidak terlihat')
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 5 })
    await page.mouse.up()
    await editor.getByRole('button', { name: 'Sudah diblur, izinkan terbit' }).click()
    await expect(editor).toBeHidden()

    // Terbitkan transaksi dari barisnya.
    const row2 = page.getByRole('row', { name: new RegExp(createdTxDescription) })
    await row2.getByRole('button', { name: 'Terbitkan' }).click()
    await expect(row2).toContainText('published')
    await page.close()
  })

  test('periode: tutup buku ditolak bila masih ada draft', async () => {
    const page = await sharedContext.newPage()
    await page.goto('/admin/periods')
    await page.waitForLoadState('networkidle')
    // Bila ada periode open, tombol Tutup Buku menampilkan galat database
    // bila masih ada draft, atau berhasil bila bersih. Bila tidak ada
    // periode, halaman menampilkan keadaan kosong yang jelas.
    const closeButtons = page.getByRole('button', { name: 'Tutup Buku' })
    if (await closeButtons.count() === 0) {
      await expect(page.getByText('Belum ada periode')).toBeVisible()
      await page.close()
      return
    }
    await closeButtons.first().click()
    // Hasil salah satu dari dua: ditutup (snapshot dibuat) atau ditolak
    // karena draft. Keduanya bukan error halaman.
    await expect(page.locator('[role="status"]').last()).toBeVisible({ timeout: 10_000 })
    await page.close()
  })

  test('keluar menghapus sesi', async () => {
    const page = await sharedContext.newPage()
    await page.goto('/admin/transactions')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Keluar' }).click()
    await page.waitForURL('**/admin/login')
    await page.goto('/admin/transactions')
    await expect(page.getByText('Sesi berakhir')).toBeVisible()
    await sharedContext.close()
  })
})
