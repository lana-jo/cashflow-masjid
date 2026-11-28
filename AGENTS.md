# AGENTS.md: Sistem Keuangan Masjid

Instruksi proyek untuk setiap agen yang bekerja di repo ini. Berlaku di atas kebiasaan umum, di bawah SOUL rules (`/home/mrj/.zcode/SOUL_RULES.md`).

---

## 1. Apa yang dibangun

Aplikasi pencatatan dan publikasi keuangan masjid. Satu deployment untuk satu masjid. Bukan SaaS.

Dua sisi:

- **Publik**: laporan pemasukan/pengeluaran per dana, bukti transaksi, informasi donasi.
- **Admin**: input transaksi, tutup buku bulanan, impor/ekspor, pengaturan.

Baca sebelum menyentuh kode:

| Berkas | Isi |
| --- | --- |
| [docs/SPEC.md](docs/SPEC.md) | model data, aturan bisnis B1–B9, hak akses |
| [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) | urutan migrasi, kontrak uang, milestone |
| [docs/DESIGN.md](docs/DESIGN.md) | aturan visual, daftar terlarang |
| [design-system/keuangan-masjid.md](design-system/keuangan-masjid.md) | token warna, font, spacing, radius |
| [docs/FREE-TIER.md](docs/FREE-TIER.md) | batas paket gratis, anggaran storage |
| [docs/RUNBOOK.md](docs/RUNBOOK.md) | prosedur operasional |
| [docs/DECISIONS.md](docs/DECISIONS.md) | 17 keputusan beserta alasannya |

---

## 2. Stack dan perintah

| Hal | Nilai |
| --- | --- |
| Framework | Nuxt 4, TypeScript, SSR |
| UI | Tailwind CSS 4, `@nuxt/ui` |
| Database | Supabase (Postgres, Auth, Storage) |
| Package manager | pnpm |
| Test | Vitest, Playwright |
| Deploy | Vercel Hobby |

```bash
pnpm dev              # server lokal
pnpm build            # build produksi
pnpm exec vue-tsc --noEmit
pnpm lint
pnpm vitest run
pnpm exec playwright test
supabase db push --remote            # terapkan migrasi ke proyek terhubung
supabase migration new <nama>        # migrasi baru, jangan edit yang lama
```

Sebelum mengklaim apa pun selesai, jalankan `vue-tsc`, `lint`, dan test. Output nyata, bukan asumsi (R77, R84).

---

## 3. Aturan keras

### 3.1 Uang

1. Nominal adalah `bigint` rupiah. Tidak ada `number` untuk uang di database, tidak ada `float` di mana pun.
2. Parse dan format hanya lewat `shared/money.ts`. Tidak ada aritmetika uang di komponen.
3. Agregasi di SQL, hasilnya `::bigint`, masuk aplikasi sebagai `BigInt`.
4. Format tampilan pakai `Intl.NumberFormat`, bukan penggabungan string manual.
5. Tidak ada kolom saldo yang bisa diedit. Saldo selalu hasil hitung atau snapshot periode.

### 3.2 Dana dan integritas

1. Kategori selalu terikat satu dana. FK komposit `(fund_id, category_id)` tidak boleh dilepas.
2. Dana `kind = 'zakat'` tidak boleh punya pengeluaran manual. Hanya lewat `distributions`.
3. Transaksi pada periode `closed` atau `published` tidak boleh diubah aplikasi maupun SQL manual.
4. Aturan di SPEC §3 (B1–B9) hidup di database sebagai trigger dan constraint. Jangan memindahkannya ke validasi aplikasi.
5. Perubahan skema = migrasi baru. Dilarang mengedit migrasi yang sudah pernah dijalankan.

### 3.3 Keamanan

1. `SUPABASE_SERVICE_ROLE_KEY` hanya di `server/`. Ada aturan ESLint `no-restricted-imports` untuk mencegah impor dari `app/`. Jangan melemahkannya.
2. RLS aktif dan `force row level security` di semua tabel. Setiap tabel baru wajib punya policy.
3. `donor_name` tidak boleh masuk view publik mana pun. Ini kebocoran data pribadi, bukan preferensi.
4. `mustahik` tertutup total untuk anon. NIK terenkripsi dengan pgcrypto.
5. Setiap mutasi memeriksa origin. Setiap route admin memanggil guard sebelum klien service role.
6. Unggah berkas: validasi magic bytes, bukan hanya `Content-Type`. Batas 5 MB. Nama file diacak.
7. Lampiran dengan `redaction_status = 'pending'` tidak boleh ikut terbit.
8. Validasi setiap URL eksternal (impor Google Sheets) terhadap allowlist host. Tolak redirect ke host lain. Ini pencegahan SSRF.

### 3.4 Batas gratis

1. Storage total 1 GB. Maksimum 3 foto per transaksi. Thumbnail 30 KB untuk daftar, asli 150 KB hanya saat diklik.
2. Egress 5 GB/bulan. Jangan kirim gambar penuh ke halaman daftar.
3. Export XLSX dan PDF dibuat di klien, bukan server.
4. Jangan menambah dependensi yang membengkakkan bundle tanpa alasan tertulis.
5. Tidak ada backup otomatis dari Supabase Free. Workflow `backup.yml` dan keep-alive tidak boleh dimatikan.

---

### 3.5 Mobile first

1. Semua tata letak dibangun dari lebar HP tanpa prefix (`< 640px`), lalu diperluas dengan `sm:`, `md:`, `lg:`. Membangun dari desktop lalu menambal dengan `max-md:` dilarang.
2. Breakpoint default Tailwind 4: `sm` 640, `md` 768, `lg` 1024, `xl` 1280. Jangan menambah breakpoint kustom tanpa alasan tertulis.
3. Setiap perubahan UI wajib dilihat pada 320px, 390px, dan 1440px sebelum dianggap selesai. 320px adalah batas bawah wajib.
4. Tabel transaksi berubah menjadi daftar berlabel di bawah 640px. Gulir horizontal pada tabel dilarang.
5. Tinggi minimum target sentuh 44px, jarak minimum 8px antar target.
6. Font input minimum 16px, dan input nominal memakai `inputmode="numeric"`, bukan `type="number"`.
7. Navigasi bawah: pil melayang, maksimum 4 tujuan, label teks ditambah ikon, tinggi 56px, jarak 16px kiri-kanan dan 12px bawah plus `env(safe-area-inset-bottom)`. `backdrop-filter` dan `--radius-lg` hanya sah di komponen ini.
8. Nav hanya tampil saat pengguna diam: sembunyi pada setiap event scroll ke arah mana pun, muncul setelah idle 600ms. Tidak ada pengecualian arah gulir atau posisi halaman.
9. Wajib fallback solid untuk nav: `@supports not (backdrop-filter: blur(1px))` dan `@media (prefers-reduced-transparency: reduce)`.
10. Nav tidak boleh menutupi konten saat diam, field input saat keyboard terbuka, atau tombol simpan lengket.
11. Dilarang `user-scalable=no` atau `maximum-scale=1`.
12. Tidak ada fungsi yang hanya bisa dipicu hover.
13. Tombol simpan pada form panjang lengket di bawah layar saat menggulir, dan nav menyembunyikan diri saat form aktif supaya tidak bertumpuk.

Detail dan alasan ada di [docs/DESIGN.md](docs/DESIGN.md) §4.

---

## 4. Anti-slop: desain

Rujukan: R45. Detail di [docs/DESIGN.md](docs/DESIGN.md) §2.

**Dilarang:**

1. Ungu, violet, indigo, magenta dalam bentuk apa pun. Termasuk token bawaan `@nuxt/ui` yang lupa dipetakan.
2. Gradien dua warna sebagai latar atau pada tombol.
3. Warna neon atau saturasi di atas 85%.
4. Lebih dari satu warna aksen.
5. Grid tiga kolom berisi ikon dalam lingkaran.
6. Semua teks rata tengah.
7. Satu radius besar di semua elemen. Kartu memakai 4px. Radius 16px hanya untuk navigasi bawah melayang.
8. Kartu di dalam kartu.
9. `backdrop-filter` tanpa alasan tertulis. Satu pengecualian yang sah dan sudah tertulis: navigasi bawah melayang di `docs/DESIGN.md` §4.6.
10. `transition: all`.
11. Bayangan tanpa offset.
12. Emoji sebagai ikon atau dekorasi.
13. Font display dekoratif atau lebih dari dua keluarga font.
14. Ilustrasi vektor buatan sendiri untuk mengisi ruang kosong.
15. Stok foto yang tidak berasal dari masjid itu sendiri.

**Wajib:**

1. Warna dari [design-system/keuangan-masjid.md](design-system/keuangan-masjid.md). Warna literal di luar token adalah temuan.
2. `font-variant-numeric: tabular-nums` pada semua angka uang.
3. Rasio kontras minimum 4,5:1 untuk teks, 3:1 untuk elemen grafis. Hitung, jangan kira.
4. Fokus keyboard terlihat di setiap elemen interaktif.
5. Status dibedakan lebih dari sekadar warna.
6. Tabel memakai `<table>` semantik dengan `<th scope>` dan `<caption>`.
7. `prefers-reduced-motion` mematikan animasi non-esensial.
8. Jarak tepi minimum 16px pada seluler, 24px pada desktop.

**Pemeriksaan cepat:**

```bash
grep -rniE "purple|violet|indigo|magenta" app/ server/ shared/ assets/
grep -rn "transition: all" app/ assets/
grep -rn "backdrop-filter" app/ assets/
grep -rniE "linear-gradient|radial-gradient" app/ assets/
grep -rnE "border-radius: *([1-9][0-9]|[0-9]{3,})px" app/ assets/
node /home/mrj/.zcode/cli/plugins/cache/zcode-plugins-official/design/0.7.2/skills/design/scripts/design-lint.mjs <halaman.html> design-system/keuangan-masjid.md --spacing
```

Keempat `grep` pertama harus menghasilkan nol, atau setiap hasil punya alasan tertulis di komentar.

**Batas linter, terverifikasi 2026-11-28**: `design-lint.mjs` menangkap warna di luar token, font di luar stack, dan spacing di luar skala (dengan `--spacing`). Linter **tidak** menangkap `border-radius` besar, `transition: all`, `backdrop-filter`, maupun gradien. Itu sebabnya empat `grep` di atas tetap wajib dijalankan. Jangan menganggap linter bersih berarti desain patuh.

---

## 5. Anti-slop: teks

Rujukan: R75. Bahasa UI: Indonesia default, English untuk `/en`.

**Dilarang:** "Welcome", "Get Started", "Learn More", "Submit", "Click Here", "Something went wrong", "An error occurred", "Please try again later", "No data available", "Oops", serta kata kosong: empower, seamless, unlock, next-gen, elevate, streamline, optimize, leverage, harness.

**Wajib:**

1. Label kontrol menyebut hasilnya: "Simpan transaksi", "Tutup buku November", "Unduh laporan PDF".
2. Galat = apa yang terjadi + status data + langkah berikutnya. Contoh di DESIGN.md §3.7.
3. Keadaan kosong = apa yang kosong + mengapa + satu aksi. Contoh di DESIGN.md §3.6.
4. Tidak ada angka, testimoni, badge, atau klaim tanpa sumber data nyata (R77b). Sistem ini menampilkan uang; angka karangan adalah kegagalan serius.
5. Tidak ada hitungan angka yang dianimasikan.

---

## 6. Anti-slop: kode

Rujukan: R76, R74.

1. Nama menyebut domain, bukan tipe: `ledgerEntries`, `fundBalance`, `closePeriod()` bukan `data`, `result`, `handleClick`.
2. Komentar menjelaskan alasan, bukan mengulang kode.
3. Tidak ada `as any`, `@ts-ignore`, atau `@ts-nocheck`. Tipe yang salah berarti modelnya salah.
4. Abstraksi baru hanya setelah tiga duplikasi nyata. Jangan membuat wrapper satu-pemakai.
5. Ikuti pola file sekitarnya. Jangan memperkenalkan pola kedua untuk masalah yang sama.
6. Tidak ada `try/catch` yang menelan galat lalu melempar ulang tanpa informasi.
7. Defensive check atas input yang sudah divalidasi zod dihapus, bukan dipertahankan.
8. Layout memakai CSS Grid atau Flex dengan `gap`, bukan margin negatif untuk merapatkan elemen.
9. Komponen yang tampil di kolom sempit dan lebar memakai container query (`@container`), bukan breakpoint viewport, bila penentu sebenarnya adalah lebar induknya.

---

## 7. Gaya kerja

1. **Baca sebelum menulis.** Untuk pertanyaan tentang kode, pakai CodeGraph bila ada `.codegraph/`, lalu baca berkas yang relevan.
2. **Satu migrasi, satu tanggung jawab.** Jangan menggabungkan perubahan tak berhubungan.
3. **Uji aturan database.** Setiap aturan B di SPEC §3 punya satu test yang mengharapkan penolakan.
4. **Uji RLS dengan klien anon.** Tanpa itu, "aman" hanya klaim.
5. **Jangan menyentuh yang tidak diminta.** Tidak ada refactor sampingan, tidak ada rename kosmetik.
6. **Catat perubahan cakupan** di `docs/DECISIONS.md`, bukan hanya di percakapan.
7. **Perbarui `CHANGELOG.md`** untuk setiap perubahan yang terlihat pengguna.
8. **Bahasa**: dokumen dan komentar kode dalam Bahasa Indonesia; nama variabel dan fungsi dalam Inggris; teks UI lewat file locale.

---

## 8. Definition of done

Sebuah perubahan belum selesai sebelum:

1. `pnpm exec vue-tsc --noEmit` bersih.
2. `pnpm lint` bersih.
3. `pnpm vitest run` hijau, termasuk test database bila migrasi berubah.
4. `pnpm build` sukses.
5. `grep -r "service_role" .output/public/` kosong.
6. Pemeriksaan anti-slop §4 dan §5 dijalankan pada berkas yang berubah.
7. UI yang berubah dilihat pada 320px, 390px, dan 1440px. Tanpa itu, klaim "selesai" belum sah.
8. Perubahan skema disertai migrasi baru, bukan edit migrasi lama.
9. Review kode oleh agen `code-reviewer` untuk perubahan non-trivial; tambah `security-reviewer` bila menyentuh auth, input, rahasia, atau akses data.

Wajib dilaporkan apa adanya: perintah yang dijalankan, hasilnya, dan yang belum diverifikasi. Dilarang mengklaim "selesai", "aman", atau "bersih" tanpa output (R77, R84).
