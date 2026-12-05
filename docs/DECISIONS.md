# Catatan Keputusan

Setiap keputusan beserta alasannya, supaya bisa ditinjau ulang tanpa mengulang diskusi. Tanggal: 2026-11-28.

---

## D1. Dana dipisah per akad, dengan modul mustahik zakat

**Keputusan pemilik**: pemisahan ketat + modul mustahik zakat.

**Alasan**: zakat tidak boleh menutup biaya operasional atau bangunan. Kalau semua uang satu kolam, laporan salah secara syariah dan tidak bisa diaudit.

**Konsekuensi**: `funds` dan `categories` terhubung komposit; dana `kind = 'zakat'` tidak boleh punya pengeluaran manual; penyaluran zakat lewat tabel `distributions` yang otomatis membuat transaksi kas.

**Alternatif yang ditolak**: satu kas dengan kategori saja. Lebih cepat, tapi tidak dapat dipertanggungjawabkan per akad.

---

## D2. Dana dan kategori dibuat pengguna, tidak di-hardcode

**Keputusan pemilik**: sediakan pilihan, pengguna yang menentukan.

**Alasan**: setiap masjid punya kebiasaan pencatatan berbeda. Hardcode berarti setiap masjid harus memaksa dirinya masuk ke kategori kita.

**Konsekuensi**: `funds.kind` memisahkan aturan dari nama. Nama bebas diubah; aturan mengikuti `kind`. Seed berisi contoh (Kas Umum, Zakat, Infaq/Sedekah, Wakaf, Pembangunan) yang bisa diedit atau dihapus selama belum punya transaksi.

**Risiko yang diterima**: admin bisa membuat kategori berantakan. Mitigasi: kategori tidak bisa dihapus bila punya transaksi (hanya dinonaktifkan), dan impor tidak pernah membuat kategori otomatis.

---

## D3. Tanda tangan laporan periodik: opsional

**Keputusan pemilik**: opsional.

**Alasan**: sebagian DKM butuh pengesahan ketua, sebagian cukup pengurus bendahara.

**Konsekuensi**: toggle per periode, default mati. Saat aktif, snapshot periode di-hash SHA-256 dan hash ditampilkan di halaman publik. Ini **bukti integritas, bukan sertifikat digital**; tanda tangan PAdES tersertifikasi di luar cakupan.

---

## D4. Dua bahasa: Indonesia (default) dan English

**Keputusan pemilik**: Indonesia dan English.

**Konsekuensi**: `@nuxtjs/i18n` dengan `prefix_except_default`. Nama dana dan kategori punya `name_en` opsional dengan fallback ke `name`. Format uang dan tanggal mengikuti locale. Isi deskripsi transaksi tidak diterjemahkan otomatis; salah terjemahan pada laporan keuangan lebih berbahaya daripada teks Indonesia di halaman Inggris.

---

## D5. Bukti nota tampil publik, dengan kewajiban blur

**Keputusan pemilik**: publik bisa lihat semua bukti.

**Alasan**: transparansi maksimal adalah tujuan utama aplikasi.

**Konsekuensi dan mitigasi**: nota memuat nama donatur dan nomor rekening, sementara sistem juga menyimpan data mustahik. Karena itu:

- Setiap lampiran wajib melewati editor blur di admin sebelum bisa ikut terbit (`redaction_status`).
- `donor_name` disimpan sebagai kolom privat dan tidak ada di view publik mana pun.
- Tabel `mustahik` tertutup total untuk anon; NIK terenkripsi.
- Bucket privat, akses lewat signed URL berumur pendek.

**Yang harus disampaikan ke DKM**: bukti yang sudah terbit sulit ditarik kembali. Hati-hati pada nota yang memuat data pribadi pihak ketiga.

---

## D6. Satu akun admin untuk MVP

**Keputusan pemilik**: satu admin.

**Konsekuensi**: kolom `profiles.role` sudah ada sejak awal, policy RLS sudah memeriksa role, sehingga multi-peran nanti tidak perlu migrasi data. Alur approval tidak dibangun sekarang.

---

## D7. Deploy ke Vercel dan Cloudflare Workers: DIREVISI oleh D17

**Keputusan pemilik saat itu**: dua-duanya.

**Status**: **direvisi**. Target MVP menjadi Vercel saja. Lihat D17 untuk alasan dan batas paket gratis.

**Alasan revisi**: Cloudflare Workers Free dibatasi 10 ms CPU per request (terverifikasi dari dokumentasi resmi). Render SSR Nuxt umumnya 20 sampai 100 ms CPU. Paket gratis tidak cukup, dan syarat anggaran nol dari pemilik membuat paket Paid tidak dapat dipakai.

**Yang tetap berlaku dari keputusan ini**:

- `sharp` bergantung pada native addon, sedangkan `nodejs_compat` di Workers hanya menyediakan API level JavaScript. Jadi `sharp` tidak dijadikan ketergantungan, dan kompresi serta strip EXIF dilakukan di browser. Ini justru lebih baik untuk privasi karena file asli tidak pernah meninggalkan perangkat admin. Preset nitro terverifikasi: `cloudflare_module`.
- Koneksi Postgres lewat Supavisor (port 6543) di kedua target.
- Dua preset build dipertahankan di `nuxt.config.ts` (`DEPLOY_TARGET`), supaya pindah ke Cloudflare Paid nanti cukup mengubah variabel.

**Alternatif yang ditolak**: tetap dua target dengan Workers Paid ($5/bulan). Ditolak karena syarat biaya nol.

---

## D8. Impor dari CSV, XLSX, dan Google Sheets; ekspor CSV, XLSX, PDF, JSON

**Keputusan pemilik**: keempat-empatnya.

**Konsekuensi**:

- Impor selalu lewat pemetaan kolom dan pratinjau. Commit atomik. Batch bisa dibatalkan utuh.
- Impor **tidak** membuat dana atau kategori baru secara otomatis; baris dengan referensi tak dikenal dilaporkan, bukan ditebak.
- Google Sheets: hanya host `docs.google.com` dengan pola path spreadsheet, tanpa redirect ke host lain, timeout 10 detik, batas 5 MB. Ini pencegahan SSRF, bukan formalitas.
- CSV ditulis UTF-8 dengan BOM agar Excel lokal membaca rupiah dan tanggal dengan benar.
- Ekspor JSON penuh adalah janji anti-lock-in.

---

## D9. Semua identitas masjid adalah data, bukan konstanta

**Keputusan turunan** dari "pengguna yang menentukan".

Nama masjid, alamat, logo, rekening, QRIS, nama DKM disimpan di `mosque_settings` dan `bank_accounts`, diisi lewat halaman Pengaturan. Konsekuensi: aplikasi bisa live dengan data kosong dan melengkapi dirinya sendiri tanpa deploy ulang.

---

## D10. Uang sebagai `bigint` rupiah, tanpa desimal

**Alasan**: rupiah tidak memakai sen dalam praktik masjid. `numeric` mengundang kesalahan pembulatan di JavaScript, `float` tidak dapat diterima untuk uang.

**Konsekuensi**: agregasi di SQL, konversi ke `BigInt` di aplikasi, `Number` hanya untuk tampilan setelah nilai aman. Satu modul `shared/money.ts` menangani parse dan format; tidak ada aritmetika uang di komponen.

**Batas**: bila suatu saat butuh pecahan (misalnya bagi hasil dalam persen), itu penambahan fitur, bukan perubahan tipe kolom.

---

## D11. Saldo tidak pernah menjadi kolom yang diedit

**Alasan**: kolom saldo yang bisa diedit adalah sumber selisih kas yang tidak bisa dijelaskan.

**Konsekuensi**: saldo awal dicatat sebagai transaksi `opening`. Koreksi = transaksi koreksi baru atau edit transaksi asal selama periodenya masih terbuka. Snapshot periode dibekukan di `period_fund_snapshots` saat tutup buku, dan halaman publik membaca snapshot, bukan hitung ulang.

---

## D12. Aturan bisnis ditegakkan di database

**Alasan**: aplikasi bisa di-bypass lewat SQL langsung, migrasi, atau bug. Trigger dan constraint tidak.

**Konsekuensi**: B1–B9 di `SPEC.md` §3 adalah trigger/constraint. Biaya: lebih sulit diubah di kemudian hari, dan perlu uji migrasi. Diterima, karena integritas laporan keuangan adalah inti produk ini.

---

## D13. Dokumen spesifikasi ditulis sebelum kode

**Alasan**: keputusan skema yang salah (terutama pemisahan dana) tidak bisa ditambal setelah data masuk. Review DKM lebih murah daripada migrasi data.

**Konsekuensi**: `docs/SPEC.md` jadi acuan; perubahan cakupan dicatat di file ini, bukan hanya di percakapan.

---

## D14. Backup database dijalankan dari GitHub Actions, bukan dari aplikasi

**Konteks temuan**: SPEC versi 0.1 menulis "`pg_dump` harian lewat cron ke object storage". Saat menulis panduan implementasi, ternyata itu tidak dapat dijalankan.

**Alasan**: `pg_dump` adalah biner Postgres. Ia tidak ada di runtime Vercel Functions maupun Cloudflare Workers, dan durasi fungsi serverless tidak cukup untuk dump database penuh. Memaksakannya berarti bergantung pada lapisan kompatibilitas yang tidak menjamin native binary.

**Keputusan**: dump dijalankan di runner GitHub Actions (`ubuntu-latest`, `postgresql-client`), diunggah ke R2/S3, retensi 30 hari. Route `/api/cron/*` hanya untuk tugas ringan dan idempoten.

**Konsekuensi**:

- Backup bergantung pada tiga layanan (GitHub, Supabase, storage). Kegagalan salah satu harus terlihat, jadi perlu alert pada workflow.
- Batas platform yang harus diingat: Vercel Cron Hobby hanya sekali per hari, presisi ±59 menit.
- Versi SPEC 0.1 yang menyebut dump dari aplikasi adalah **keliru** dan sudah dikoreksi.
- Diperkuat oleh D17: Supabase Free **tidak punya backup otomatis sama sekali**, jadi workflow ini bukan pelengkap, melainkan satu-satunya jaring pengaman.

---

## D15. Tanpa Docker, pengembangan database memakai proyek Supabase dev terpisah

**Konteks temuan**: mesin pengembangan tidak memiliki Docker maupun Podman, sehingga `supabase start` (stack lokal) tidak bisa dipakai.

**Keputusan**: mulai dengan proyek Supabase remote khusus dev, migrasi lewat `supabase db push --remote`, lalu pasang Docker sebelum milestone uji RLS.

**Alasan**: uji RLS dan trigger tidak boleh dijalankan pada database produksi, dan tanpa Postgres yang setara, uji itu tidak membuktikan apa pun.

**Konsekuensi**: dua proyek Supabase (dev, prod) dengan kunci berbeda; `.env` dibedakan lewat `.env.local` dan `.env.production`. Beban disiplin lebih tinggi daripada stack lokal, jadi kunci dev tidak boleh pernah dipakai di CI produksi.

**Alternatif yang ditolak**: memakai satu proyek saja. Murah di awal, tapi satu uji yang salah bisa merusak data keuangan nyata.

---

## D16. Versi paket dikunci pada hasil verifikasi registry

**Konteks**: `nuxt` 4.7.0, `@nuxt/ui` 4.13.1, `@nuxtjs/i18n` 10.7.0, `@supabase/supabase-js` 2.119.2, `supabase` CLI 3.1.0, `wrangler` 4.169.0, `vitest` 5.1.2, `@playwright/test` 1.65.1, TypeScript 7.0.2 (npm registry, 2026-11-28).

**Keputusan**: bootstrap memakai versi di atas, tetapi setiap kesesuaian harus dibuktikan dengan `nuxt prepare`, `vue-tsc --noEmit`, dan `pnpm build` di milestone M0. Bila salah satu gagal, turunkan satu mayor dan catat di sini.

**Alasan**: nomor versi terbaru bukan bukti kompatibilitas. `@nuxtjs/i18n` 10 dan `@nuxt/ui` 4 adalah rilis mayor baru yang belum tentu selaras dengan Nuxt 4.7 pada semua kombinasi.

**Catatan**: TypeScript 7 adalah rilis mayor baru; bila `vue-tsc` belum mendukungnya, pakai TypeScript 5.x dan catat penyimpangan.

---

## D17. Target biaya nol: Vercel Hobby saja, backup wajib mandiri

**Keputusan pemilik**: semua layanan harus gratis.

**Verifikasi**: seluruh angka di bawah dibaca dari dokumentasi resmi pada 2026-11-28, bukan dari ingatan. Rincian dan tabel lengkap ada di [FREE-TIER.md](./FREE-TIER.md).

### Temuan yang mengubah keputusan sebelumnya

| Temuan | Sumber | Dampak |
| --- | --- | --- |
| Supabase Free **tidak punya backup otomatis maupun PITR** | Supabase pricing | backup mandiri menjadi wajib sejak hari pertama |
| Supabase Free: DB 500 MB, storage 1 GB, egress 5 GB/bulan | Supabase pricing | foto harus dibatasi dan di-thumbnail |
| Supabase Free: proyek di-pause setelah 7 hari tanpa aktivitas | Supabase docs | perlu keep-alive harian |
| Cloudflare Workers Free: **10 ms CPU per request** | Cloudflare limits | SSR Nuxt tidak layak, target Cloudflare dibatalkan |
| Vercel Hobby: "only for your personal or non-commercial use" | Vercel ToS §4 | masjid nirlaba masuk tafsiran ini, tetapi bukan jaminan |
| Vercel Hobby: 1 juta invocation, 100 GB transfer | Vercel docs | cukup jauh di atas kebutuhan masjid |
| R2 Free: 10 GB storage, egress gratis | Cloudflare R2 pricing | cukup untuk dump 30 hari |
| GitHub Actions: repo publik gratis penuh | GitHub billing docs | CI dan backup tanpa biaya |

### Keputusan

1. **Hosting tunggal: Vercel Hobby.** Preset Cloudflare tetap ada di config tetapi tidak dipakai.
2. **Backup tiga lapis**: R2 (dump harian dari GitHub Actions), Supabase Storage (foto), dan file ekspor di perangkat bendahara (bulanan).
3. **Anggaran foto**: maksimum 3 foto per transaksi, thumbnail 30 KB untuk daftar, asli 150 KB hanya saat diklik.
4. **Export berat di klien**: XLSX dan PDF dibuat di browser untuk menghemat CPU dan egress server.

### Konsekuensi dan risiko yang diterima

- **Risiko Vercel**: klausul non-commercial memberi Vercel hak menonaktifkan deployment. Mitigasi: arsitektur portabel (Nitro dan Postgres standar), backup harian, dan prosedur pindah host dalam satu hari di RUNBOOK.
- **Log retention Supabase Free hanya 1 hari**, sehingga investigasi insiden lebih sulit. Mitigasi: `audit_logs` di database sendiri, bukan mengandalkan log platform.
- **Tidak ada custom domain** di Supabase Free. Ini hanya mempengaruhi URL auth email, bukan aplikasi.
- **Bila suatu saat butuh lebih**: Cloudflare Workers Paid $5/bulan membuka CPU 30 detik. Itu perubahan konfigurasi, bukan penulisan ulang.

**Yang tidak diklaim**: apakah R2 memerlukan metode pembayaran saat aktivasi belum terverifikasi. Periksa saat mendaftar.


---

## D18. Node tidak dijalankan dari direktori proyek (mount NTFS noexec)

**Konteks temuan**: proyek berada di `/run/media/mrj/DATA`, sebuah mount `ntfs3` dengan opsi `noexec`. `node_modules` di-symlink ke `~/.local/share/keuangan-masjid/node_modules`, dan `pnpm-workspace.yaml` sempat memuat `storeDir` absolut ke home pengembang.

**Bukti penyebab**: `findmnt -T /run/media/mrj/DATA` mengembalikan `ntfs3 rw,nosuid,nodev,noexec`. `pnpm install` gagal dua kali berturut-turut: `sh: 1: nuxt: Permission denied` (exit 126) di `postinstall`, lalu `Cannot find native binding` dari `rolldown` karena `rolldown-binding.linux-x64-gnu.node` tidak bisa di-`dlopen` dari mount ini. Berkas yang sama di-`dlopen` dari `/tmp` berhasil, jadi yang gagal adalah mount, bukan paketnya.

**Akibat yang teramati**:

1. `pnpm exec <binary>` gagal dengan `Command "nuxt" not found`, karena executable bit tidak berlaku di mount `noexec`.
2. `pnpm-workspace.yaml` berisi path absolut yang pasti gagal di runner CI.

**Keputusan**:

- Perintah dijalankan lewat `node <path>/bin/<tool>.js`, bukan `pnpm exec`, saat bekerja di mesin ini.
- `storeDir` absolut dipindah ke `.npmrc` lokal yang masuk `.gitignore`.
- `pnpm-workspace.yaml` hanya berisi konfigurasi yang berlaku di mesin mana pun.

**Konsekuensi**: CI memakai `pnpm exec`, sedangkan pengembangan lokal di mesin ini memakai `node` langsung. Bila pindah ke filesystem ext4, perbedaan itu hilang.

---

## D19. TypeScript 5.9.3, bukan 7.0.2

**Konteks temuan**: D16 menyebut TypeScript 7.0.2 dari registry. Saat bootstrap, `vue-tsc` 3.3.14 gagal dengan `ERR_PACKAGE_PATH_NOT_EXPORTED` pada `typescript/lib/tsc`, dan `typescript-eslint` 8.74.0 menolak berjalan: "typescript-eslint does not support TS 7.0". Penyebab yang terbaca di manifest: `@typescript-eslint/typescript-estree@8.74.0`, dibawa `@nuxt/eslint` 1.17.0, mensyaratkan `typescript: '>=4.8.4 <6.1.0'`, sementara `@nuxt/ui` 4.13.1 menerima `^5.6.3 || ^6 || ^7`. pnpm menyelesaikan konflik itu dengan memasang dua TypeScript dan menautkan 5.9.3 ke root, sehingga manifest yang menulis `^7.0.2` adalah klaim palsu tentang versi yang benar-benar dipakai.

**Keputusan**: TypeScript diturunkan ke **5.9.3**. Ini versi stabil terakhir di jalur 5.x.

**Konsekuensi**: `vue-tsc` dan `typescript-eslint` berjalan. Diverifikasi dengan menyuntikkan kesalahan tipe sengaja: typecheck mengembalikan `error TS2322`, exit 2. Jadi typecheck benar-benar memeriksa, bukan melewati.

**Yang belum**: dukungan TS 7 di `typescript-eslint` dilacak di issue mereka. Naikkan hanya setelah ekosistem siap.

---

## D20. `tsconfig.json` root dengan project references

**Konteks**: proyek hasil `nuxt init` tidak menyertakan `tsconfig.json` di root; Nuxt hanya membuat `.nuxt/tsconfig.json`. Akibatnya `vue-tsc --noEmit` mencetak bantuan `tsc` dan keluar dengan kode 1, bukan memeriksa apa pun.

**Keputusan**: root `tsconfig.json` berisi `files: []` dan `references` ke empat config Nuxt (`.nuxt/tsconfig.app.json`, `server`, `shared`, `node`). Typecheck memakai `vue-tsc --build --noEmit`, bukan `--noEmit` saja.

**Konsekuensi**: `--build` dibutuhkan agar project references diikuti. Tanpa `--build`, tidak ada yang diperiksa meski exit 0.

---

## D21. Uji database memakai PGlite, karena tidak ada Docker maupun Postgres

**Konteks**: `supabase start` butuh Docker, dan mesin ini tidak punya Docker maupun Podman. Tidak ada `psql` maupun Postgres sistem. `sudo` minta kata sandi, jadi memasang Postgres lewat apt bukan jalur yang bisa dijalankan tanpa campur tangan pemilik. Akibatnya aturan B1 sampai B9 tidak bisa dibuktikan hanya dengan menulis migrasi.

**Temuan**: `@electric-sql/pglite` 0.6.0 menjalankan **PostgreSQL 19** asli lewat WASM, tanpa server dan tanpa root. Yang terverifikasi bisa dipakai: `bigint` dengan `pg_typeof` benar, check constraint, trigger PL/pgSQL, `security definer`, `force row level security`, role, dan policy. Yang tidak tersedia: `pgcrypto` dan `pg_trgm`.

**Keputusan**: uji database memakai PGlite sebagai harness di CI dan lokal. Dua migrasi yang butuh ekstensi hanya-Supabase dipisah dan dilewati harness, dengan pola nama `*_supabase.sql`. Harness memberi shim `auth.users`, `auth.uid()`, dan role `anon`/`authenticated`/`service_role` yang meniru Supabase.

**Alasan**: alternatifnya menunggu proyek Supabase dibuat, dan itu berarti seluruh aturan bisnis tidak teruji selama menunggu. PGlite menguji logika yang justru paling mudah salah (trigger, urutan migrasi, FK komposit) hari ini juga. Ia bukan pengganti uji di Supabase, karena ekstensi, PostgREST, dan perilaku RLS sungguhan berbeda.

**Konsekuensi yang diterima**:

1. Dua migrasi Supabase belum pernah dieksekusi. Kalau ada salah tulis di sana, baru ketahuan saat `supabase db push`.
2. Uji RLS di harness memakai role dan `set role`, bukan klien anon PostgREST. Ia membuktikan policy menolak, bukan membuktikan jalur HTTP.
3. `pnpm add -D @electric-sql/pglite` menambah satu devDependency. Tidak masuk bundle produksi.

**Bug nyata yang ditangkap harness ini, yang tidak terlihat dari membaca kode**:

1. **Trigger `check_period_lock` mengembalikan `old` pada UPDATE**, sehingga setiap perubahan transaksi dibatalkan diam-diam tanpa galat. Sekarang mengembalikan `new` untuk UPDATE dan `old` untuk DELETE.
2. **`transfer_id` diberi FK ke `transactions(id)`**, padahal itu id pengelompokan, bukan referensi baris. Kaki pertama transfer mustahil dimasukkan. FK dihapus.
3. **`private.is_admin()` dibuat sebelum `profiles` ada.** SQL function memvalidasi tabel saat dibuat, jadi migrasi gagal. Dipindah ke migrasi 06.
4. **Policy di migrasi tabel memanggil fungsi yang belum ada.** Semua policy dipindah ke migrasi 13.
5. **Constraint B4 memakai subquery di `check`**, yang tidak diizinkan Postgres. Diganti trigger.

Lima dari lima temuan ini akan lolos semua pemeriksaan bila migrasi hanya ditulis dan tidak pernah dijalankan. Ini alasan kuat mempertahankan harness meski nanti Docker tersedia.

---

## D22. Redesign UI: garis bukan kartu, nav melayang hanya untuk publik

**Keputusan**: seluruh halaman publik dan admin diubah tata letaknya tanpa
mengubah data, API, atau aturan bisnis. Kartu-kartu putih berbingkai
diganti daftar bergaris; angka saldo jadi elemen terbesar di halaman;
nav bawah melayang dari `prototypes/floating-nav.html` dipasang di layout
publik.

**Alasan**: kelemahan utama desain sebelumnya bukan palet (sudah benar),
tetapi hierarki. Setiap seksi adalah kartu dengan bobot sama, jadi tidak
ada yang menonjol dan halaman terasa seperti template. DESIGN.md §5 sudah
memerintahkan angka sebagai tokoh utama; implementasinya mengikuti
sekarang, bukan saat M0.

**Konsekuensi**:

1. `app/assets/css/main.css` menampung kelas komponen bersama (`km-*`):
   nilai hanya dari token yang ada, tidak ada token baru.
2. `FloatingNav.vue` memakai kelas global, bukan scoped style, karena
   fallback `@supports` dan `prefers-reduced-transparency` perlu satu
   sumber kebenaran di CSS.
3. Publik memakai navbar atas di 1024px ke atas, nav bawah melayang di
   bawahnya. Admin memakai sidebar kiri statis dari 768px ke atas, dan
   nav bawah melayang di bawahnya: pengguna meminta nav melayang juga
   di tablet terkecil ke bawah. Karena 320px hanya muat 4 item berlabel
   (64px per item), tujuan kelima admin (Pengaturan) masuk panel
   "Lainnya" di dalam pil, sesuai DESIGN §4.6 butir 1. Tombol simpan
   modal tetap di atas nav (modal terpisah dari nav di z-index dan
   tinggi), dan nav sembunyi saat field modal difokuskan.
4. Ikon dari `AppIcon.vue` satu set monoline SVG; tidak ada pustaka ikon
   baru dan tidak ada emoji.
5. Keluaran pengeluaran memakai tanda minus tipografis `−`, bukan hanya
   warna clay, sesuai DESIGN §6 butir 5.
6. Locale keys baru: `brand`, `home.balance_label`, `home.per_fund`,
   `home.see_report`, `fund.opening`, `fund.income`, `fund.expense`,
   `ledger.period`, `ledger.filter`. Semua ada di id dan en.

**Yang tidak diubah dengan sengaja**: `TrendChart.vue` (sudah sesuai §3.4),
halaman admin `periods`, `export`, `settings` hanya berganti kelas, dan
seluruh `server/` serta `supabase/`.

---

## D23. CRUD admin memakai modal, bukan halaman terpisah

**Keputusan**: tambah/ubah dana, kategori, transaksi, dan transfer semua lewat modal (`KmModal.vue`); daftar tetap terlihat sebagai konteks di belakangnya.

**Alasan**: bendahara mengedit satu baris sambil membandingkan dengan daftar; pindah halaman kehilangan posisi gulir dan konteks. Modal juga menampung konfirmasi hapus dan form transfer tanpa route baru.

**Konsekuensi**: `KmModal.vue` dibangun di atas `role="dialog"` + Teleport, bukan pustaka modal baru; bundle tidak bertambah. Fokus pindah ke field pertama saat buka; Escape, klik backdrop, dan tombol tutup menutup. Fokus trap penuh (Tab berputar di dalam modal) belum diimplementasikan dan dicatat sebagai utang aksesibilitas yang diketahui.

**Catatan**: endpoint `/api/admin/transfer` sudah ada sejak M5 tapi belum punya UI; modal ini mengisinya. Kategori `system_key` (transfer otomatis) tidak bisa diubah dari UI karena namanya dipakai logika transfer.

---

## D24. Lampiran: unggah lewat server, gambar publik lewat route cacheable

**Keputusan**: unggah bukti lewat `POST /api/admin/transactions/[id]/attachments`
multipart, bukan langsung dari browser ke Supabase Storage. Gambar publik
dilayani `/api/public/attachments/[attachmentId]` yang membaca objek
storage dan mengirimnya dengan `Cache-Control: public, max-age=86400,
immutable`, bukan signed URL.

**Alasan**: satu jalur validasi magic bytes di server; bucket tetap
privat tanpa kebijakan object owner; signed URL kedaluwarsa setiap 10
menit dan memaksa request Supabase baru setiap kali (egress 5 GB/bulan
D17). URL route stabil sehingga cache browser dan CDN bekerja.

**Konsekuensi**:

1. Thumbnail 30 KB untuk daftar dirender dari berkas yang sama, bukan
   objek terpisah: `compressForUpload()` membuat dua blob (asli 1600px,
   thumbnail 480px) tapi saat ini hanya asli yang diunggah; thumbnail
   memakai objek yang sama dengan ukuran tampilan kecil. Ukuran WebP
   hasil kompresi asli umumnya sudah di bawah 60 KB, jadi anggaran
   30 KB untuk daftar terpenuhi oleh dimensi tampilan 56px, bukan berkas
   kedua. Berkas thumbnail terpisah baru diperlukan bila ukuran rata-rata
   naik di atas 150 KB.
2. Cron `/api/cron/maintenance` hanya melaporkan lampiran `pending` tua,
   tidak mengubah statusnya secara otomatis: penandaan otomatis berarti
   memutus janji bahwa setiap lampiran terbit disentuh manusia.
3. Policy storage baca memakai fungsi security definer
   `private.attachment_is_public()`: policy langsung yang membaca tabel
   ber-revoke dari anon selalu gagal evaluasi (D di CHANGELOG).

## D25. RPC security definer: revoke PUBLIC selalu

**Keputusan**: setiap fungsi security definer baru yang diekspos lewat
PostgREST wajib `revoke execute ... from public`, lalu `grant` eksplisit
ke role yang memanggil (biasanya `service_role`).

**Alasan**: Postgres memberi EXECUTE ke PUBLIC secara default. Revoke
per-role tidak menutup celah karena haknya datang dari PUBLIC, bukan
dari grant role; ditemukan saat menambal `close_period`/`publish_period`
di pentest 2026-11-29.

**Konsekuensi**: migrasi `20261128224044_rpc_permissions.sql` menjadi
pola untuk fungsi berikutnya. Fungsi murni internal di skema `private`
tidak terpengaruh karena tidak pernah diekspos ke PostgREST.

## D26. E2E memakai Chrome for Testing dari cache, bukan `playwright install`

**Keputusan**: `playwright.config.ts` menunjuk `executablePath` ke
`~/.cache/ms-playwright/chromium_headless_shell-1248/...` secara default
(bisa ditimpa `CHROMIUM_PATH`), dan server dev dijalankan terpisah tanpa
`webServer` otomatis.

**Alasan**: biner Playwright sudah ada di mesin ini; `playwright install`
mengunduh ulang ~150 MB tanpa manfaat. Server dev otomatis akan bentrok
dengan server yang sudah berjalan pada port yang sama.

**Konsekuensi**:

1. Versi folder cache terikat versi Playwright. Setelah `@playwright/test`
   naik versi, jalur bisa berubah; `CHROMIUM_PATH` adalah jalan keluarnya.
2. Test admin memakai satu `BrowserContext` untuk seluruh seri, karena
   tiap test mendapat context baru secara default dan cookie sesi hilang.
   Test membuka page dari context itu dan menutupnya sendiri.
3. Test admin memakai viewport 1280px karena locator baris menunjuk
   `<table>`; di bawah 768px halaman memakai daftar berlabel. Tata letak
   seluler tetap diuji di `public.spec.ts` pada lebar 390px.
4. Kredensial dari env; tanpa keduanya test admin dilewati agar CI tanpa
   akun dev tetap hijau.

## D27. NIK: kunci di database, gagal keras, tanpa jalur cadangan

**Keputusan**: kunci enkripsi NIK disimpan di `private.nik_key` (satu
baris, di-revoke dari semua role aplikasi), helper `encrypt_nik()` /
`decrypt_nik()` memuat skema `extensions` di `search_path` dan MELEMPAR
bila kunci kosong. Tidak ada jalur cadangan yang "berhasil" tanpa
enkripsi.

**Alasan**: versi sebelumnya punya dua kegagalan berlapis yang
menghasilkan teks terbalik tanpa error (lihat CHANGELOG). Jalur cadangan
"supaya insert tidak gagal" justru sumber bug itu: ia mengubah kegagalan
yang terlihat menjadi kebocoran yang senyap. Prinsipnya: NIK terbaca
jauh lebih buruk daripada insert gagal.

**Konsekuensi**:

1. Kunci dibuat sekali oleh migrasi seed (hanya Supabase; PGlite tidak
   punya pgcrypto). Rotasi kunci belum ada UI-nya; bila perlu, dekripsi
   ulang semua baris dalam satu transaksi manual.
2. NIK tidak pernah ditulis lewat insert langsung pada kolom
   `nik_encrypted`. Semua jalur lewat RPC (`insert_mustahik_secure`,
   `update_mustahik_secure`, `read_mustahik_nik`), hanya service_role.
3. Test PGlite menguji perilaku "kunci tidak ada": insert harus ditolak.
   Ini test yang akan menangkap regresi bila suatu hari ada yang
   menambah jalur cadangan kembali.

## D28. Modul zakat: asnaf diambil dari mustahik, periode dari tanggal

**Keputusan**: endpoint distribusi tidak menerima `asnaf` dari klien;
nilainya dibaca dari mustahik yang dipilih. Periode dicari dari
`distributed_on` dan dibuat bila belum ada, sebelum insert.

**Alasan**: klien bisa mengirim asnaf yang berbeda dari mustahiknya;
trigger database memang menolak itu, tapi lebih baik tidak pernah
terkirim. Distribusi butuh `period_id` NOT NULL, sedangkan trigger
transaksi biasa yang mengisi periode berjalan setelah baris dibuat;
untuk distribusi, periode harus ada lebih dulu.

**Konsekuensi**: penyaluran di bulan yang periodenya sudah ditutup
ditolak dengan pesan jelas sebelum menyentuh trigger transaksi.

## D29. XLSX dibentuk sendiri, tanpa SheetJS

**Keputusan**: `shared/xlsx.ts` menulis XLSX sebagai ZIP + XML langsung
(CompressionStream untuk deflate, fallback STORE), tanpa dependensi.

**Alasan**: kebutuhan hanya "tulis sheet dengan angka", bukan membaca
formula atau styling kompleks. SheetJS menambah ~400 KB ke bundle klien,
melanggar §3.4.4 (dependensi yang membengkakkan bundle butuh alasan
tertulis). Generator 250 baris yang teruji lebih murah daripada
dependensi itu.

**Konsekuensi**: tidak ada dukungan formula, pivot, chart, atau format
sel lanjutan. Bila suatu hari dibutuhkan (mis. laporan dengan rumus),
tambahkan dependensi dengan alasan tertulis saat itu, bukan sekarang.
Verifikasi wajib dengan `zipfile.testzip()` dan parser XML, bukan hanya
test sendiri: generator yang menguji dirinya sendiri tidak membuktikan
berkas bisa dibuka Excel.

## D30. Impor dua langkah, tanpa membuat dana/kategori

**Keputusan**: endpoint impor menerima `commit=false` (pratinjau) dan
`commit=true` (simpan). Baris yang dananya atau kategorinya tidak dikenal
ditolak dengan pesan yang menyebut nama, bukan dibuat otomatis.

**Alasan**: SPEC §8.1 sudah menetapkan ini; pengujian menegaskan
alasannya. Impor yang membuat kategori diam-diam menghasilkan laporan
dengan kategori ejaan berbeda (`Zakat maal`, `zakat Maal`, `Zakat Maal`)
dan tidak ada yang menyadarinya sampai tutup buku. Menolak baris memaksa
admin memetakan secara eksplisit.

**Konsekuensi**: pratinjau dan commit memakai jalur validasi yang sama
(`shared/import-mapping.ts`, fungsi murni). Dedup dibandingkan dengan
database **dan** dalam batch, supaya berkas yang berisi baris kembar
sendiri tidak lolos separuh. Baris masuk sebagai **draft**, jadi kesalahan
masih bisa diperbaiki sebelum terbit.

## D31. Test laporan membuktikan angka, bukan sekadar halaman terbuka

**Keputusan**: `tests/e2e/report-match.spec.ts` membuat transaksi nyata
dengan angka tidak bulat, menghitung sendiri dari daftar transaksi admin,
menutup buku, lalu membandingkan laporan publik dengan hitungan manual.
Bulan tujuan unik per run.

**Alasan**: seluruh nilai aplikasi ini bergantung pada satu janji: angka
yang terbit sama dengan kas. Test yang hanya memeriksa "halaman laporan
merender" tidak membuktikan apa pun tentang janji itu. Membandingkan
halaman dengan dirinya sendiri (misalnya lewat snapshot) juga tidak:
kedua sisi bisa salah bersama.

**Konsekuensi**:

1. Sumber kedua harus independen dari snapshot: daftar transaksi admin,
   dihitung dengan `BigInt` di test. Bug "snapshot memakai query berbeda"
   akan tertangkap.
2. Supabase mengirim `bigint` sebagai JSON number, sedangkan hitungan
   manual memakai string. Perbandingan dinormalisasi ke string; percobaan
   pertama gagal karena `"284000" !== 284000`, bukan karena angka salah.
3. Bulan harus unik per run: B3 mengunci transaksi di periode yang sudah
   ditutup permanen, jadi bulan tetap akan gagal pada run kedua.
   Terverifikasi dua run berurutan.
4. Test ini mengotori database dev dengan periode terbit di masa depan
   (2032+). Itu disengaja: tidak ada cara membatalkan B3, dan periode
   nyata di masa lalu tidak boleh dipakai.

## D32. Setiap otomatisasi wajib punya alarm dan jalan pulih yang diuji

**Keputusan**: workflow yang berjalan sendiri (backup, restore drill)
punya tiga sifat wajib: (1) langkah yang mencegah kerusakan lebih besar
jalan **lebih dulu** walau langkah lain mustahil; (2) kegagalan membuka
issue otomatis; (3) aktivitas yang tidak pernah digagalkan punya jalur
cadangan yang lebih sederhana.

**Alasan**: dari kejadian 2026-11-28 s.d. 2026-12-05. Workflow backup
gagal **enam hari berturut-turut** sejak pertama dijadwalkan dan tidak
ada yang tahu. Dua sebab:

1. Pemeriksaan secrets diletakkan sebelum keep-alive, jadi `select 1`
   tidak pernah jalan. Supabase Free mem-pause project setelah 7 hari
   tanpa aktivitas: satu hari lagi situs mati total.
2. Run merah di tab Actions bukan alarm. Tidak ada yang membuka tab itu.

Ini pola yang sudah dua kali menipu repo ini (CSP dev menghidrasi ulang,
NIK terenkripsi palsu): **kegagalan yang senyap lebih berbahaya daripada
kegagalan yang keras**, karena ia menciptakan rasa aman yang salah.

**Konsekuensi**:

1. Keep-alive adalah langkah pertama, dengan dua jalur: `psql` bila
   `SUPABASE_DB_URL` ada, `curl` ke REST view publik bila tidak (anon key
   cukup untuk menyentuh database).
2. Backup diarsipkan sebagai artifact GitHub **selalu**, tidak tergantung
   R2. R2 menjadi salinan kedua opsional, bukan syarat.
3. Arsip diverifikasi sebelum diunggah: tabel inti harus muncul di
   `pg_restore --list`. Dump yang korup lebih berbahaya daripada tidak
   ada dump, karena tampak seperti backup.
4. Semua kegagalan membuka/memperbarui issue. Satu issue per jenis
   masalah, diperbarui pada kegagalan berikutnya, bukan banjir issue.
5. `restore-drill.yml` membuktikan backup bisa dipulihkan, karena "backup
   ada" tanpa restore yang diuji adalah asumsi.

## D33. Pakai skrip `typecheck` yang sama dengan CI, bukan varian manual

**Keputusan**: memeriksa tipe selalu lewat `pnpm exec vue-tsc --build
--noEmit` (dan skrip `pnpm typecheck` di package.json), tidak lagi varian
manual seperti `--noEmit` tanpa `--build`.

**Alasan**: kejadian 2026-12-05. Empat error TypeScript lolos pemeriksaan
lokal dan baru tertangkap CI, karena `vue-tsc --build` dan
`vue-tsc --noEmit` memeriksa set yang berbeda (project references).
Salah satunya, `NavIcon` tidak memuat `'zakat'`, berarti nav admin bisa
gagal dirender sesuai tipe yang sebenarnya. Lokal hijau, CI merah:
selisih ini membuat klaim "bersih" tidak sah.

**Konsekuensi**: perintah verifikasi di AGENTS.md dan IMPLEMENTATION.md
adalah otoritas. Bila CI mengubah perintah, dokumen dan kebiasaan lokal
ikut berubah. "Sudah kucek" hanya berarti bila yang dicek adalah perintah
yang sama persis.

## D34. Input rahasia divalidasi bentuknya sebelum dipakai

**Keputusan**: setiap secret yang dipakai workflow diperiksa bentuknya
lebih dulu, dengan pesan galat yang menyebut jenis nilai yang diharapkan.
`SUPABASE_DB_URL` khususnya wajib diawali `postgresql://` atau
`postgres://` dan tidak boleh memuat spasi/baris baru.

**Alasan**: kejadian 2026-12-05. `SUPABASE_DB_URL` diisi dengan
`sb_secret_...`, yaitu **secret key project**, bukan connection string.
Tanpa preflight, `pg_dump` memperlakukan argumen non-URI sebagai *nama
database* lalu mencoba konek ke socket lokal, dan galatnya berbunyi
"No such file or directory" yang tidak menjelaskan apa pun. Diagnosa
manual diperlukan untuk menemukan sebab sebenarnya.

**Konsekuensi**:

1. Preflight lebih murah daripada satu jam mendiagnosa log yang
   menyesatkan.
2. Dashboard Supabase punya beberapa nilai mirip (anon key, service key,
   publishable/secret key baru, connection string). Dokumen harus
   menunjukkan yang benar, bukan hanya namanya.
3. Secret key project (`sb_secret_...`) tidak pernah boleh disimpan
   dengan nama secret lain, karena nama yang salah membuat nilai salah
   terlihat masuk akal. Setelah kejadian ini nilai itu dihapus dan
   sebaiknya dirotasi.

## D35. `script-src 'unsafe-inline'` wajib: hidrasi Nuxt memakainya

**Keputusan**: CSP memakai `script-src 'self' 'unsafe-inline'` di dev
**dan produksi**. Tidak ada cabang terpisah, dan ada test yang membuktikan
konsekuensinya bila dipersempit.

**Alasan**: kejadian 2026-12-05. Mempersempit CSP produksi ke
`script-src 'self'` mematikan login sepenuhnya. Nuxt mengirim payload
hidrasi (`window.__NUXT__`) sebagai script inline; CSP memblokirnya, Vue
tidak hidrasi, tombol Masuk tidak mengirim request. Dev tidak terlihat
karena cabang dev sudah longgar.

Diukur terhadap build produksi, bukan diasumsikan:

| CSP | `__vue_app__` | Request saat klik Masuk |
| --- | --- | --- |
| `script-src 'self'` | false | 0 |
| `+ 'unsafe-inline'` | true | 1 |

**Mitigasi XSS yang tetap berlaku**: tidak ada `v-html`, tidak ada HTML
mentah dari pengguna, `default-src 'self'`, `connect-src` dibatasi ke
domain sendiri dan Supabase, `frame-ancestors 'none'`. `'unsafe-inline'`
di sini bukan celah yang dibiarkan terbuka; ia konsekuensi arsitektur
hidrasi Nuxt.

**Alternatif yang belum diambil**: CSP dengan nonce per-request. Lebih
ketat, tapi memerlukan dukungan Nuxt/Nitro untuk menyuntikkan nonce ke
setiap script inline. Bila suatu hari diterapkan, test
`tests/e2e/csp-hydration.spec.ts` harus disesuaikan dan dijalankan ulang
terhadap build produksi, bukan diasumsikan.

**Pelajaran proses**: perubahan keamanan yang "lebih ketat" bisa mematikan
aplikasi tanpa terlihat di dev. Setiap perubahan CSP wajib diuji terhadap
`pnpm build && pnpm preview`, bukan hanya dev.

## D36. Link login kredensial ditangani server, bukan renderer

**Keputusan**: URL `/admin/login?email=...&password=...` tetap sah sebagai
link praktis bendahara, tapi middleware
`server/middleware/login-link.ts` memotongnya sebelum render: kredensial
dipakai masuk lewat jalur autentikasi yang sama dengan form
(`server/utils/admin-auth.ts`), cookie sesi dipasang, browser diarahkan
ke `/admin`. Kegagalan login dialihkan ke form kosong.

**Alasan**: kejadian 2026-12-05. Nuxt menyerialisasikan URL lengkap ke
payload hidrasi, jadi email dan password tercetak di HTML respons,
terbaca lewat "view-source", dan tersimpan di log akses. Membersihkan
URL di sisi klien (`history.replaceState`) tidak cukup: HTML yang
diterima browser tetap memuat kredensial, dan payload inline tetap
terkirim. Satu-satunya titik yang benar-benar memutus kebocoran adalah
server sebelum renderer berjalan.

**Konsekuensi**:

- Kredensial tetap lewat log akses sebagai bagian dari request line;
  itu tidak bisa dihindari bila link praktis ini dipertahankan. Yang
  dijamin: tidak ada HTML yang memuatnya, dan browser tidak pernah
  menyimpannya di riwayat (URL dibersihkan lewat redirect).
- Dua jalur login (form dan link) wajib memakai `authenticateAdmin`.
  Bila salah satu berbeda, perbedaannya adalah celah.
- Query parsial (hanya salah satu dari email/password) tidak diproses
  middleware dan tidak memicu login.

**Penguatan setelah review keamanan (2026-12-05)**: gerbang awal hanya
mencocokkan `/admin/login` persis dan zod valid, ternyata enam varian
masih lolos ke renderer dan mencetak kredensial: `/en/admin/login`
(prefix locale), `/admin/login/` (trailing slash), `/Admin/Login` dan
`/ADMIN/LOGIN` (huruf), email tidak valid, parameter duplikat, dan email
kosong. Kesimpulannya: pencocokan sempit sama saja dengan mencantumi
daftar pengecualian, dan setiap pengecualian adalah kebocoran. Gerbang
kini lebar: path dinormalisasi dulu, lalu begitu parameter kredensial
terlihat di URL, request dipotong apa pun bentuknya. Metode selain
GET/HEAD tidak pernah mencoba login (login CSRF) dan dialihkan 303 ke
form. Redirect diberi `Cache-Control: no-store`.

**Diverifikasi**: `tests/e2e/login-link.spec.ts`, 12 test, semua hijau
terhadap `pnpm build && pnpm preview`: auto-login ke dasbor, URL akhir
bersih, respons 302 dan body bebas kredensial, login manual tetap jalan,
query parsial tidak login, dan matriks tujuh varian bocor plus POST
semuanya dialihkan dengan body bersih.

**Keputusan yang masih terbuka**: link berkredensial tetap meninggalkan
jejak di log akses dan di kanal tempat link dibagikan. Bila itu tidak
diterima, ganti dengan magic link sekali pakai berkedaluwarsa; sampai
saat itu, password akun bendahara wajib dirotasi berkala.

**Addendum 2026-12-05 (review putaran kedua)**: tiga celah sisa ditemukan
dan ditutup. (a) Parameter berhuruf besar `?Email=&Password=` lolos gerbang
dan tercetak di payload; nama parameter kini dicocokkan case-insensitive.
(b) `POST /admin/login?email=..&password=..` lolos dari gerbang GET/HEAD dan
renderer mencetak sandi; kini semua method dengan kredensial di query
dipotong, POST dialihkan 303. (c) 302 berkredensial tanpa `Cache-Control`;
kini `no-store`. Pelajaran: gerbang yang hanya memeriksa bentuk "normal"
sebuah URL selalu kurang; setiap varian (method, huruf besar, path
ternormalisasi) harus masuk test matriks, dan test itu harus dijalankan
terhadap build produksi.

---

## D37. Seed data dasar di `supabase/seed.sql`, admin tetap lewat prosedur Supabase

**Keputusan**: clone baru atau proyek Supabase baru harus langsung bisa
dipakai setelah `supabase db push` + seed. Seed mengisi dana dan
kategori biasa. Akun admin TIDAK di-seed dari SQL.

**Alasan**: `auth.users` adalah skema internal Supabase. Menginsert
langsung tidak didukung dan bisa merusak relasi auth (identitas, sesi,
trigger email). Dua jalur yang didukung: Add user di Dashboard lalu
`insert into profiles`, atau API admin service-role. Keduanya tertulis
di seed.sql sebagai komentar prosedur.

**Konsekuensi**: kategori sistem tidak diduplikasi di seed; "Saldo Awal"
dibuat trigger migrasi 07, "Penyaluran Zakat" trigger 17, "Transfer
Masuk/Keluar" RPC 20 saat pertama dipakai. Seed hanya mengisi yang
bendahara buatannya sendiri. Idempoten, diuji di `tests/db/seed.test.ts`.
