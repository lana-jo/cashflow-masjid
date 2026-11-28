# Spesifikasi: Sistem Keuangan Masjid

Status: **draft untuk direview DKM**. Belum ada kode.
Versi: 0.1 · 2026-11-28

---

## 1. Tujuan dan ruang lingkup

Aplikasi pencatatan dan publikasi keuangan masjid. Dua sisi:

- **Publik**: laporan pemasukan/pengeluaran, saldo per dana, bukti transaksi, dokumentasi kegiatan.
- **Admin**: input transaksi, kelola dana dan kategori, tutup buku bulanan, impor/ekspor data.

Bukan SaaS. Satu deployment untuk satu masjid. Multi-masjid di luar cakupan, tetapi skema tidak dibuat agar mustahil ditingkatkan.

### 1.1 Prinsip yang mengikat seluruh desain

1. **Dana dipisah per akad.** Zakat tidak boleh menutup biaya bangunan. Wakaf terikat peruntukannya. Ini batasan syariah, bukan preferensi UI.
2. **Ledger tunggal sebagai satu-satunya sumber kebenaran.** Saldo adalah hasil hitung, tidak pernah kolom yang diedit manual.
3. **Angka yang sudah dipublikasi tidak berubah.** Periode tertutup menolak perubahan di level database.
4. **Privasi orang > transparansi angka.** Nominal dan bukti terbuka; identitas donatur dan mustahik tertutup.
5. **Bisa keluar kapan saja.** Semua data dapat diekspor utuh tanpa aplikasi ini.

---

## 2. Model data

Rupiah disimpan sebagai `bigint` tanpa desimal. Tidak ada `numeric`, tidak ada `float` untuk uang.

### 2.1 `funds`: dana

Dana dibuat oleh admin, tidak di-hardcode. Kolom `kind` menentukan aturan yang berlaku.

| Kolom | Tipe | Keterangan |
| --- | --- | --- |
| `id` | uuid | PK |
| `code` | text unique | slug, dipakai di URL dan ekspor |
| `name` | text | nama tampilan, bebas diubah |
| `name_en` | text null | fallback ke `name` |
| `kind` | enum | `zakat`, `wakaf`, `infaq`, `umum`, `pembangunan`, `lainnya` |
| `description` | text null | akad atau peruntukan, tampil di halaman publik |
| `is_active` | bool | nonaktif = tidak muncul di form baru, riwayat tetap |
| `sort_order` | int | urutan tampil |

Aturan per `kind`:

| kind | Pemasukan | Pengeluaran |
| --- | --- | --- |
| `zakat` | transaksi biasa | **hanya** via `distributions` |
| `wakaf` | transaksi biasa | transaksi biasa, `description` wajib |
| `infaq`, `umum`, `pembangunan`, `lainnya` | transaksi biasa | transaksi biasa |

### 2.2 `categories`: kategori

Milik satu dana. Tidak ada kategori lintas dana; ini yang mencegah salah posting.

| Kolom | Tipe | Keterangan |
| --- | --- | --- |
| `id` | uuid | PK |
| `fund_id` | uuid | FK `funds` |
| `direction` | enum | `income` / `expense` |
| `name`, `name_en` | text | |
| `is_active`, `sort_order` | | |

Constraint: `unique (fund_id, id)` agar bisa jadi target composite FK.

### 2.3 `transactions`: jurnal

| Kolom | Tipe | Keterangan |
| --- | --- | --- |
| `id` | uuid | PK |
| `fund_id` | uuid | FK |
| `category_id` | uuid | FK komposit `(fund_id, category_id)` |
| `type` | enum | `income`, `expense`, `opening`, `transfer_in`, `transfer_out` |
| `amount` | bigint | selalu positif, `check (amount > 0)` |
| `occurred_on` | date | tanggal transaksi |
| `period_id` | uuid | diisi trigger dari `occurred_on` |
| `description` | text | wajib untuk `expense` dan `opening` |
| `donor_name` | text null | **privat**, lihat §6 |
| `method` | enum null | `cash`, `transfer`, `qris`, `other` |
| `reference_no` | text null | nomor referensi bank |
| `transfer_id` | uuid null | pengelompokan dua kaki transfer |
| `distribution_id` | uuid null | terisi otomatis untuk penyaluran zakat |
| `status` | enum | `draft` / `published` |
| `created_by`, `created_at`, `updated_at`, `deleted_at` | | soft delete |

Arah saldo diturunkan dari `type`:

```
income, opening, transfer_in   → +
expense, transfer_out          → -
```

**Transfer antar dana** membuat tepat dua baris dengan `transfer_id` sama: satu `transfer_out` dari dana asal, satu `transfer_in` ke dana tujuan, nominal identik. Tidak ada kolom saldo yang disentuh.

**Saldo awal** dicatat sebagai transaksi `opening` dengan kategori khusus per dana (`Saldo Awal`, dibuat otomatis saat dana dibuat). Konsekuensinya: membetulkan saldo awal = membetulkan transaksi, dan jejaknya terlihat.

### 2.4 `periods`: periode buku

| Kolom | Tipe | Keterangan |
| --- | --- | --- |
| `id` | uuid | PK |
| `year_month` | date unique | selalu tanggal 1 |
| `status` | enum | `open`, `closed`, `published` |
| `closed_at`, `published_at` | timestamptz null | |
| `signature_hash` | text null | SHA-256 snapshot, bila tanda tangan diaktifkan |
| `signed_by` | text null | nama penanda tangan, diisi manual |
| `notes` | text null | catatan laporan bulanan |

`open` → boleh apa saja. `closed` → transaksi terkunci, masih bisa dibuka kembali oleh admin (tercatat di audit). `published` → terkunci permanen, tampil publik.

### 2.5 `period_fund_snapshots`

Dibuat saat periode ditutup. Satu baris per dana: `opening_balance`, `total_income`, `total_expense`, `closing_balance`. Ini yang dibaca halaman publik, bukan hitung ulang dari transaksi, sehingga laporan yang sudah terbit tidak bergeser ketika data lama dikoreksi.

### 2.6 `attachments`: bukti

| Kolom | Tipe | Keterangan |
| --- | --- | --- |
| `id` | uuid | PK |
| `transaction_id` | uuid | FK, cascade |
| `storage_path` | text | `receipts/{yyyy}/{uuid}.webp` |
| `mime`, `size_bytes`, `width`, `height` | | |
| `redaction_status` | enum | `pending`, `redacted`, `no_pii` |
| `caption` | text null | |

### 2.7 `mustahik` dan `distributions` (fase P1)

`mustahik`: `id`, `name`, `nik_encrypted` (bytea, pgcrypto), `address`, `phone`, `asnaf`, `is_active`, `notes`. **Tidak pernah dapat dibaca anon.**

`distributions`: `id`, `period_id`, `fund_id` (harus `kind = 'zakat'`), `mustahik_id`, `asnaf` (enum 8 asnaf), `amount`, `distributed_on`, `notes`.

Trigger pada `distributions` membuat baris `transactions` bertipe `expense` di dana zakat dengan kategori `Penyaluran Zakat` dan mengisi `distribution_id`. Dengan begitu laporan penyaluran dan laporan kas tidak mungkin berbeda.

### 2.8 `mosque_settings`

Satu baris. Nama masjid, alamat, logo, kontak, rekening (bisa lebih dari satu, tabel `bank_accounts`), QRIS, nama DKM, zona waktu. **Semua diisi lewat UI Pengaturan**, bukan konstanta kode, agar aplikasi bisa live sebelum data lengkap.

### 2.9 `audit_logs`

Append-only. `id`, `at`, `actor_id`, `actor_email`, `table_name`, `record_id`, `action`, `before`, `after` (jsonb), `ip`, `user_agent`. Diisi trigger untuk `transactions`, `funds`, `categories`, `periods`, `distributions`, `mosque_settings`. `revoke update, delete` dari semua role aplikasi.

### 2.10 `import_batches`

Mencatat setiap impor: `id`, `file_name`, `source` (`csv`/`xlsx`/`gsheet`), `row_count`, `inserted`, `skipped`, `failed`, `mapping` (jsonb), `created_by`, `created_at`. Baris transaksi hasil impor menyimpan `import_batch_id`, sehingga satu impor bisa dibatalkan seluruhnya.

---

## 3. Aturan bisnis yang ditegakkan database

Semua di bawah ini trigger atau constraint, bukan validasi aplikasi. Alasan: aplikasi bisa di-bypass lewat SQL langsung atau bug; database tidak.

| # | Aturan | Implementasi |
| --- | --- | --- |
| B1 | Kategori harus milik dana yang sama dengan transaksi | FK komposit `(fund_id, category_id)` |
| B2 | Arah kategori harus cocok dengan tipe transaksi | trigger `check_category_direction` |
| B3 | Transaksi di periode `closed`/`published` tidak bisa diubah/dihapus | trigger `check_period_lock` |
| B4 | Dana `zakat` tidak boleh punya transaksi `expense` manual | trigger `check_zakat_expense` |
| B5 | Transfer harus tepat dua kaki, nominal sama, dana berbeda | trigger `check_transfer_pair` |
| B6 | `amount > 0`, tidak ada nilai negatif | check constraint |
| B7 | Transaksi `published` wajib punya minimal satu lampiran bila nominal > 1.000.000 | trigger, dapat dilewati dengan flag `no_receipt_reason` |
| B8 | Menutup periode butuh semua transaksi berstatus `published` atau dihapus | prosedur `close_period()` |
| B9 | Snapshot periode tidak bisa ditulis selain oleh `close_period()` | `revoke insert/update` dari role aplikasi |

B7 dan B8 adalah friksi yang disengaja. Tanpa itu, laporan publik akan penuh transaksi tanpa bukti.

---

## 4. Sisi publik

Rute: `/` (Indonesia), `/en` (English).

| Halaman | Isi |
| --- | --- |
| Beranda | saldo total, total masuk/keluar bulan berjalan, kartu saldo per dana, tautan laporan terbaru |
| `/laporan` | daftar periode terbit, dari terbaru |
| `/laporan/[yyyy-mm]` | saldo awal, tabel pemasukan per kategori, tabel pengeluaran per kategori, saldo akhir per dana, catatan, hash tanda tangan bila ada |
| `/transaksi` | ledger terbit, filter dana/kategori/bulan, pencarian deskripsi, thumbnail bukti |
| `/dana/[code]` | halaman per dana: akad, saldo, riwayat, grafik 12 bulan |
| `/galeri` | dokumentasi kegiatan dari lampiran berlabel `kegiatan` |
| `/donasi` | rekening, QRIS, kontak DKM |

Ketentuan:

- Hanya periode `published` dan transaksi `published` yang tampil.
- `donor_name` tidak pernah keluar dari server. View publik tidak memuat kolom itu.
- Bukti nota tampil publik (keputusan pemilik). Setiap lampiran wajib melewati editor blur di admin sebelum bisa ikut terbit.
- Grafik: SVG/CSS ringan, tanpa library chart berat. Tren 12 bulan dan komposisi pengeluaran.
- Halaman laporan punya print stylesheet A4 untuk cetak dan PDF.
- Aksesibilitas: kontras WCAG AA, navigasi keyboard, tabel dengan `<caption>` dan `<th scope>`.

---

## 5. Sisi admin

Rute `/admin`, dilindungi Supabase Auth (email + password). Tanpa registrasi publik; akun admin dibuat manual lewat seed/CLI.

| Halaman | Fungsi |
| --- | --- |
| Dasbor | saldo per dana, transaksi draft, periode belum ditutup, peringatan lampiran `pending` |
| Transaksi | tabel dengan filter, form tambah/edit, upload bukti dengan editor blur |
| Transfer | form dua dana, nominal, keterangan |
| Dana & Kategori | CRUD, tidak bisa hapus dana yang punya transaksi (hanya nonaktifkan) |
| Periode | daftar bulan, tombol tutup buku, pratinjau laporan, publish, batalkan publish |
| Penyaluran Zakat | mustahik, penyaluran per periode (P1) |
| Impor | unggah CSV/XLSX atau tempel URL Google Sheets, pemetaan kolom, pratinjau, commit, riwayat |
| Ekspor | CSV, XLSX, PDF per periode, ekspor penuh untuk backup |
| Pengaturan | identitas masjid, rekening, preferensi bahasa, tanda tangan |
| Audit | log perubahan, baca saja |

### 5.1 Alur input yang cepat

Bendahara sering input 20 transaksi sekaligus dari buku kas. Karena itu:

1. Form default: tanggal hari ini, dana terakhir dipakai, kategori terakhir dipakai.
2. Input nominal menerima `50000`, `50.000`, `50rb`, `50k` dan menormalkan ke `50000`.
3. Tombol **"Simpan dan tambah lagi"** mempertahankan konteks.
4. Mode **input cepat**: satu baris per transaksi, tanpa foto, untuk transaksi kecil; foto bisa ditambahkan belakangan.
5. Draft disimpan otomatis, jadi tab tertutup tidak menghilangkan pekerjaan.

---

## 6. Privasi dan keamanan

### 6.1 Pemisahan data

| Data | Anon | Admin | Catatan |
| --- | --- | --- | --- |
| View agregat dan laporan terbit | baca | baca | satu-satunya akses anon |
| Tabel transaksi mentah | tidak | penuh | `revoke all` dari anon |
| `donor_name` | tidak | ya | tidak ada di view publik mana pun |
| `mustahik` | tidak | ya | NIK terenkripsi |
| Lampiran transaksi terbit | baca | ya | via signed URL |
| Lampiran transaksi draft | tidak | ya | |
| `audit_logs` | tidak | baca | tulis hanya lewat trigger |

### 6.2 RLS

- RLS aktif dan `force row level security` pada semua tabel, sebagai lapisan kedua setelah `revoke`.
- Policy admin: `exists (select 1 from profiles where id = auth.uid() and role = 'admin' and is_active)`.
- Policy anon: tidak ada policy tulis; baca hanya lewat view `security definer` milik role migrasi, dengan `grant select` eksplisit ke `anon`.
- Storage: bucket privat. Policy baca objek memeriksa keberadaan lampiran pada transaksi `published`. Policy tulis hanya admin.
- Service role key hanya di server route Nuxt (`server/utils/supabase-admin.ts`), tidak pernah di `runtimeConfig.public`.

### 6.3 Unggah berkas

1. Kompresi dan konversi ke WebP dilakukan **di browser** dengan `canvas`. Ini sekaligus menghapus EXIF dan GPS, dan membuat satu jalur kode yang jalan di Vercel maupun Cloudflare.
2. Server memvalidasi magic bytes, bukan hanya `Content-Type`, batas 5 MB, dan dimensi minimum.
3. Nama file diacak (uuid). Path tidak dapat ditebak.
4. Editor blur di form admin, wajib disentuh sebelum `redaction_status` berubah dari `pending`.

### 6.4 Lain-lain

- Header: CSP ketat, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, HSTS.
- Mutasi lewat server route dengan pemeriksaan origin (CSRF).
- Login dibatasi percobaan; Supabase Auth menangani rate limit dan lockout.
- Tanda tangan periode bersifat **bukti integritas, bukan sertifikat digital**. `signature_hash` = SHA-256 dari JSON kanonik snapshot. Halaman publik menampilkan hash sehingga perubahan bisa dideteksi. Tanda tangan kriptografis (PAdES) di luar cakupan.

---

## 7. Internasionalisasi

- `@nuxtjs/i18n`, strategi `prefix_except_default`: `/` = `id`, `/en` = `en`.
- `defaultLocale: 'id'`. Preferensi tersimpan di cookie; tidak ada redirect paksa berbasis header.
- Semua teks UI di file locale, tanpa string keras di komponen.
- Nama dana dan kategori punya `name_en` opsional; fallback ke `name`.
- Format: `id-ID` → `Rp 1.250.000`, tanggal `28 November 2026`. `en` → `IDR 1,250,000`, `28 November 2026`.
- Laporan PDF/cetak mengikuti locale halaman aktif.
- Isi `description` transaksi tidak diterjemahkan otomatis. Tidak ada mesin terjemahan; salah terjemahan pada laporan keuangan lebih berbahaya daripada teks Indonesia di halaman Inggris.

---

## 8. Impor dan ekspor

### 8.1 Impor

Sumber: CSV, XLSX, Google Sheets.

Alur: unggah/tempel → deteksi header → **pemetaan kolom** (tanggal, dana, kategori, tipe, nominal, keterangan, metode, referensi) → **pratinjau** dengan baris valid, peringatan, dan galat → commit.

Ketentuan:

- Commit berjalan dalam satu transaksi database. Gagal di tengah = tidak ada yang masuk.
- Deteksi duplikat: hash dari `(occurred_on, amount, fund_id, normalized_description)`. Duplikat dilewati, dilaporkan, tidak menggagalkan batch.
- Baris dengan dana atau kategori tidak dikenal: **tidak** dibuat otomatis. Dilaporkan agar admin memetakan eksplisit. Membuat kategori diam-diam adalah cara tercepat mengacaukan laporan.
- Setiap batch tercatat di `import_batches` dan bisa dibatalkan utuh selama periodenya belum ditutup.
- Google Sheets: hanya URL `docs.google.com/spreadsheets/...` yang diterima, pola divalidasi ketat (cegah SSRF), fetch server-side dengan timeout 10 detik dan batas 5 MB, tanpa mengikuti redirect ke host lain.

### 8.2 Ekspor

| Format | Isi |
| --- | --- |
| CSV | UTF-8 dengan BOM agar Excel lokal membaca rupiah dan tanggal dengan benar; delimiter `;` opsional |
| XLSX | satu sheet per dana plus sheet ringkasan, header berformat, kolom nominal sebagai angka |
| PDF | laporan periode, siap cetak A4 |
| JSON penuh | semua tabel, untuk migrasi keluar |

Ekspor penuh adalah janji anti-lock-in. Kalau aplikasi ini ditinggalkan, data tetap utuh dan terbaca.

---

## 9. Arsitektur teknis

| Lapisan | Pilihan |
| --- | --- |
| Framework | Nuxt 4 + TypeScript, SSR |
| UI | Tailwind CSS 4 + Nuxt UI |
| Database/Auth/Storage | Supabase (Postgres 15+, Auth, Storage) |
| Migrasi | Supabase CLI, SQL berversi di `supabase/migrations/` |
| Uji | Vitest untuk logika, Playwright untuk alur kritis (login, input, tutup buku, laporan publik) |
| Deploy | Vercel Hobby (satu target) |
| CI/CD | GitHub Actions: typecheck, lint, unit test, build, `supabase db push` saat migrasi berubah, backup harian |

Target Cloudflare dihapus dari MVP. Pada paket gratis, Workers dibatasi 10 ms CPU per request, sementara render SSR Nuxt biasanya 20 sampai 100 ms CPU. Rincian dan alternatif ada di [FREE-TIER.md](./FREE-TIER.md).

### 9.1 Yang berbeda antara Vercel dan Cloudflare

Bagian ini disimpan sebagai referensi bila suatu saat deploy ke Cloudflare Paket Paid. Pada Paket gratis Workers, CPU 10 ms membuat SSR Nuxt tidak layak.

| Hal | Vercel | Cloudflare Workers |
| --- | --- | --- |
| Preset nitro | otomatis | `cloudflare_module` |
| `sharp` | tersedia | **tidak diandalkan**: `nodejs_compat` hanya menyediakan API level JavaScript, bukan native addon |
| Cron | Vercel Cron memanggil HTTP | Cron Trigger memanggil handler |
| Koneksi Postgres | pooler Supavisor (port 6543) | pooler wajib, koneksi langsung akan habis |

Sharp membutuhkan native addon. `nodejs_compat` di Workers hanya menyediakan API level JavaScript, jadi `sharp` tidak dijadikan ketergantungan dan kompresi gambar dilakukan di browser (§6.3). Cron backup dijalankan dari GitHub Actions, bukan dari platform.

### 9.2 Struktur direktori

```
app/
  pages/           publik + admin
  components/
  layouts/
  composables/
i18n/locales/{id,en}.json
server/
  api/             route admin, cron, impor, ekspor
  utils/           supabase client, guard, format uang
shared/            tipe, enum, skema zod
supabase/
  migrations/
  seed.sql
tests/
docs/
```

### 9.3 Kontrak uang

Satu modul `shared/money.ts`: parse input pengguna (`50rb`, `50.000`, `50000`) ke `bigint`, dan format ke tampilan. Tidak ada aritmetika uang di komponen. Semua agregasi di SQL (`sum`), dengan tipe `bigint`, lalu dikonversi ke `BigInt` di aplikasi. `Number` hanya untuk tampilan setelah nilai berada di rentang aman.

---

## 10. Backup dan operasi

1. **Supabase Free tidak menyediakan backup otomatis maupun PITR.** Ini batasan paket gratis dan menjadi alasan utama backup mandiri wajib ada sejak hari pertama, bukan setelah rapi.
2. **`pg_dump` harian dijalankan dari GitHub Actions**, bukan dari aplikasi: biner Postgres tidak tersedia di runtime serverless maupun Workers. Hasil dump diunggah ke object storage terpisah (R2/S3), retensi 30 hari.
3. **Keep-alive database** dijalankan oleh workflow yang sama, satu query per hari, untuk mencegah project pausing setelah 7 hari tanpa aktivitas pada paket Free.
4. **Route `/api/cron/*`** hanya untuk tugas ringan (cek integritas snapshot, penanda lampiran basi), karena Vercel Cron Hobby dibatasi sekali per hari dengan presisi ±59 menit.
5. **Ekspor mandiri**: halaman admin punya tombol ekspor penuh; DKM menyimpannya setiap akhir bulan. Ini lapisan ketiga yang tidak bergantung pada layanan mana pun.
6. **Restore drill**: prosedur di `docs/RUNBOOK.md`, diuji setiap bulan, bukan sekali sebelum serah terima.
7. **Monitoring**: uptime check pada halaman publik, alert pada kegagalan workflow backup.

Rincian perintah ada di [IMPLEMENTATION.md](./IMPLEMENTATION.md) §9, batas paket gratis di [FREE-TIER.md](./FREE-TIER.md), dan prosedur operasional di [RUNBOOK.md](./RUNBOOK.md) §2.

---

## 11. Fase

| Fase | Isi | Definisi selesai |
| --- | --- | --- |
| **P0** | Skema + RLS + B1–B9, auth admin, CRUD transaksi, transfer, lampiran + blur, tutup buku, publik ID/EN, audit log | Semua alur inti lulus Playwright; RLS diuji dengan anon key; laporan bulan cocok dengan hitung manual |
| **P1** | Mustahik + penyaluran 8 asnaf, impor CSV/XLSX/Sheets, ekspor CSV/XLSX/PDF/JSON, halaman galeri | Impor 200 baris uji cocok 100%; ekspor bisa diimpor ulang tanpa selisih |
| **P2** | Multi-peran (bendahara/ketua/auditor), 2FA TOTP, grafik lanjutan, aset/inventaris, pengingat infaq Jumat | Sesuai kebutuhan DKM |

Estimasi kasar P0: 8–12 jam kerja berurutan tanpa revisi desain. Perkiraan, bukan janji; keputusan format laporan biasanya yang paling banyak memakan waktu.

---

## 12. Di luar cakupan

Ditulis agar tidak jadi ekspektasi yang salah:

- Multi-masjid / SaaS, billing, tenant isolation.
- Pembayaran online (Midtrans/Xendit), rekonsiliasi otomatis mutasi bank.
- Aplikasi mobile native.
- Akuntansi double-entry penuh dengan neraca dan jurnal umum.
- Tanda tangan digital tersertifikasi (PSrE).
- OCR nota otomatis.
- Terjemahan otomatis isi transaksi.

---

## 13. Pertanyaan terbuka untuk DKM

1. Zakat fitrah dan zakat maal: satu dana dengan kategori berbeda (usulan saya), atau dua dana terpisah?
2. Perlu lampiran dokumentasi kegiatan yang berdiri sendiri, tidak menempel ke transaksi? (mempengaruhi `/galeri`)
3. Retensi data mustahik: berapa lama disimpan setelah penyaluran?
4. Siapa yang berwenang membatalkan publish periode? Saat ini hanya admin tunggal.
5. Perlu halaman "laporan tahunan" gabungan 12 bulan sebagai satu PDF?
