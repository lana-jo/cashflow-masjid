# Cashflow Masjid

Aplikasi pencatatan dan publikasi keuangan masjid: pemasukan dari wakaf, infaq, zakat, dan sedekah; pengeluaran untuk pembangunan, kebersihan, kegiatan, dan kamar mandi. Sisi publik menampilkan laporan yang sudah ditutup bukunya, lengkap dengan bukti foto. Sisi admin mengelola transaksi, dana, kategori, dan tutup buku bulanan.

Dibangun dengan Nuxt 4 + TypeScript + Supabase. Berjalan sepenuhnya di paket gratis: Vercel Hobby, Supabase Free, Cloudflare R2, dan GitHub Actions.

## Prinsip yang mengikat desain

1. **Dana dipisah per akad.** Zakat tidak boleh menutup biaya bangunan. Wakaf terikat peruntukannya. Ini batasan syariah, bukan preferensi UI.
2. **Ledger tunggal sebagai satu-satunya sumber kebenaran.** Saldo adalah hasil hitung, tidak pernah kolom yang diedit manual.
3. **Angka yang sudah dipublikasi tidak berubah.** Periode tertutup menolak perubahan di level database, bukan hanya di UI.
4. **Privasi orang lebih penting daripada transparansi angka.** Nominal dan bukti terbuka; identitas donatur dan mustahik tertutup, NIK terenkripsi.
5. **Bisa keluar kapan saja.** Semua data dapat diekspor utuh tanpa aplikasi ini.

## Status

**Tahap M0 selesai: kerangka aplikasi, belum ada data.** Belum ada migrasi database, belum ada autentikasi, belum ada transaksi.

Yang sudah berjalan: Nuxt 4 dengan i18n Indonesia/English, token desain terpasang sebagai Tailwind theme, kontrak uang `bigint` beserta 11 unit test, dua workflow GitHub Actions (CI dan backup), dan guard yang menggagalkan build bila kunci `service_role` bocor ke bundle client.

## Dokumentasi

| Dokumen | Isi |
| --- | --- |
| [docs/SPEC.md](docs/SPEC.md) | model data, aturan bisnis B1–B9, hak akses, fase P0–P2 |
| [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) | urutan migrasi, kontrak uang, pipeline unggah, milestone |
| [docs/DESIGN.md](docs/DESIGN.md) | aturan visual, mobile first, daftar terlarang |
| [design-system/keuangan-masjid.md](design-system/keuangan-masjid.md) | token warna, font, spacing, radius beserta rasio kontras terukur |
| [docs/FREE-TIER.md](docs/FREE-TIER.md) | batas paket gratis dan konsekuensinya |
| [docs/DECISIONS.md](docs/DECISIONS.md) | 20 keputusan beserta alasan dan yang ditolak |
| [docs/RUNBOOK.md](docs/RUNBOOK.md) | checklist tutup buku, backup, restore, insiden |
| [AGENTS.md](AGENTS.md) | aturan kerja untuk kontributor dan agen |
| [CHANGELOG.md](CHANGELOG.md) | riwayat versi |

## Menjalankan lokal

Butuh Node 24 atau lebih baru dan pnpm 12.

```bash
pnpm install
cp .env.example .env
pnpm dev
```

Buka `http://localhost:3000` untuk Indonesia dan `http://localhost:3000/en` untuk English.

Tanpa kredensial Supabase, halaman publik tetap tampil memakai teks statis. Database, autentikasi, dan unggah berkas baru dibutuhkan mulai M1.

### Perintah

```bash
pnpm dev                          # server pengembangan
pnpm build                        # build produksi
pnpm exec vitest run              # unit test
pnpm exec eslint .                # lint
pnpm exec vue-tsc --build --noEmit  # typecheck
```

Catatan untuk mesin dengan mount `noexec`: jalankan lewat `node node_modules/<tool>/bin/<tool>.js`. Lihat [docs/DECISIONS.md](docs/DECISIONS.md) D18.

## Uji

Unit test menutup kontrak uang: parsing input pengguna seperti `50rb`, `1.250.000`, hingga penolakan `1,5jt` karena rupiah tidak memakai sen.

```bash
pnpm exec vitest run
```

Aturan database (B1–B9) dan RLS akan diuji pada M1. Uji RLS wajib memakai klien anon; tanpa itu, "aman" hanya klaim.

## Deploy

| Layanan | Paket | Catatan |
| --- | --- | --- |
| Vercel | Hobby | hosting utama |
| Supabase | Free | Postgres, Auth, Storage |
| Cloudflare R2 | Free | arsip dump harian |
| GitHub Actions | Free | CI dan backup |

**Batasan yang harus diketahui:** Supabase Free tidak menyediakan backup otomatis maupun point-in-time recovery. Satu-satunya salinan otomatis adalah dump harian ke R2 lewat workflow `backup.yml`, ditambah ekspor bulanan manual. Vercel Hobby dibatasi untuk penggunaan non-commercial dan dapat menonaktifkan deployment tanpa pemberitahuan. Rincian dan mitigasi ada di [docs/FREE-TIER.md](docs/FREE-TIER.md).

### Secret yang dibutuhkan

| Nama | Dipakai oleh |
| --- | --- |
| `SUPABASE_DB_URL` | workflow backup |
| `R2_ENDPOINT`, `R2_BUCKET`, `R2_KEY_ID`, `R2_SECRET` | workflow backup |

Sampai secret ini diisi, workflow `backup` gagal dengan pesan yang jelas dan tidak mengklaim berhasil.

## Kontribusi

Baca [AGENTS.md](AGENTS.md) sebelum menulis kode. Ringkasnya: uang selalu `bigint`, aturan bisnis hidup di database bukan di aplikasi, tidak ada warna ungu atau gradien, label tombol menyebut hasilnya, dan setiap klaim "selesai" harus disertai output perintah yang benar-benar dijalankan.

## Lisensi

Belum ditentukan.
