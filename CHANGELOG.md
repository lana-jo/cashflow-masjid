# Changelog

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id/1.1.0/). Versi mengikuti [SemVer](https://semver.org/lang/id/).

Fase saat ini: **P1 selesai (zakat, impor, ekspor XLSX, galeri, cetak A4), backup punya alarm dan uji restore otomatis**. M0-M3, P1, dan jaring pengaman backup selesai.

---

## [Unreleased]

### Diperbaiki: link login dengan kredensial tercetak di HTML

Link praktis `/admin/login?email=...&password=...` yang dibagikan ke
bendahara membawa kredensial sampai ke renderer. Nuxt menyerialisasikan
URL lengkap (termasuk query) ke payload hidrasi di dalam HTML, jadi email
dan password tercetak di sumber halaman, terbaca lewat "view-source",
dan tersimpan di log akses server maupun proxy.

**Perbaikan**: middleware `server/middleware/login-link.ts` memotong
request di server sebelum render. Kredensial divalidasi, dipakai masuk
lewat jalur yang sama dengan form login (`authenticateAdmin`:
rate limit, Supabase, profil admin), cookie sesi dipasang, lalu browser
diarahkan ke `/admin` yang bersih. HTML manapun yang dikirim tidak pernah
memuat kredensial. Logika autentikasi dipindah ke
`server/utils/admin-auth.ts` supaya kedua jalur (form dan link) menjalankan
pemeriksaan yang sama persis tanpa duplikasi.

**Diverifikasi** terhadap build produksi (`pnpm build && pnpm preview`)
dengan `tests/e2e/login-link.spec.ts` (12/12 hijau): auto-login masuk
dasbor, URL akhir `/admin` tanpa query, respons pertama 302 dan body-nya
bebas email/password, login manual tetap jalan, dan query parsial tidak
memicu login.

**Review keamanan menemukan gerbang awal terlalu sempit.** Enam varian
link masih lolos ke renderer dan mencetak kredensial di payload hidrasi:
prefix locale `/en/admin/login`, trailing slash, `/Admin/Login` dan
`/ADMIN/LOGIN`, email tidak valid, parameter duplikat, dan email kosong.
Perbaikan: path dinormalisasi (prefix locale, trailing slash, huruf
besar-kecil) sebelum dicocokkan; begitu salah satu parameter kredensial
ada di URL, request dipotong di middleware bagaimanapun bentuknya, dan
hanya yang bisa dipakai login yang dirender sebagai redirect. Metode
selain GET/HEAD tidak pernah mencoba login (login CSRF) dan dialihkan
dengan 303 ke form bersih. Respons redirect diberi `Cache-Control:
no-store` supaya URL berkredensial tidak tersimpan di cache proxy.
Ketujuh varian ditambahkan sebagai test matriks permanen, dan ketujuhnya
sekarang 302/303 dengan body bebas kredensial.

**Review putaran berikutnya menemukan tiga sisa celah, semuanya
ditutup dan diverifikasi live:**

1. Parameter berhuruf besar (`?Email=&Password=`) lolos gerbang dan
   tetap tercetak di payload. Nama parameter kini dicocokkan tanpa
   memedulikan huruf besar-kecil.
2. `POST /admin/login?email=...&password=...` lolos dari gerbang
   GET/HEAD dan renderer mencetak sandi di HTML. Ditemukan test E2E
   (gagal sebelum perbaikan, hijau sesudahnya): kini semua method dengan
   kredensial di query dipotong, POST dialihkan 303 ke form bersih.
3. Respons 302 berkredensial tidak punya `Cache-Control`, jadi
   secara teori bisa tersimpan di cache bersama. Kini `no-store`.

Verifikasi akhir: E2E `login-link.spec.ts` 12/12 hijau, seluruh suite
E2E 37/37 hijau terhadap build produksi, `vue-tsc` dan `eslint` bersih,
`vitest` 176/176.

### Ditambah: `supabase/seed.sql` untuk deploy baru

Clone baru atau proyek Supabase baru sebelumnya berupa aplikasi kosong:
tanpa dana, tanpa kategori, tanpa akun admin. Semua data dasar hanya ada
di proyek remote yang dibuat manual. Seed mengisi 4 dana milik masjid
(infaq-jumat, pembangunan, zakat-maal, operasional) beserta kategori
biasanya; kategori sistem ("Saldo Awal", "Penyaluran Zakat") tetap dibuat
trigger migrasi, bukan seed. Akun admin tidak bisa dibuat dari SQL murni
(`auth.users` adalah skema internal Supabase), jadi seed memuat dua
prosedur yang didukung (Dashboard Add user, atau API admin) beserta
`insert into profiles` yang menyertainya.

Idempoten: dijalankan dua kali tidak menduplikasi apa pun. Diuji di
harness PGlite (`tests/db/seed.test.ts`): 4 dana, 7 kategori infaq-jumat
termasuk "Saldo Awal" dari trigger, kategori transfer memang belum ada
sebelum transfer pertama, dan anon tetap ditolak menulis setelah seed.

### Diperbaiki: login produksi mati total karena CSP

CSP produksi dibuat `script-src 'self'` (tanpa `'unsafe-inline'`). Nuxt
mengirim payload hidrasi sebagai **script inline**, jadi CSP memblokirnya,
Vue tidak pernah hidrasi, dan tombol Masuk tidak memicu request apa pun.
Dev tidak terlihat karena cabang dev sudah memakai `'unsafe-inline'`.

**Dibuktikan dua arah** terhadap build produksi sungguhan
(`pnpm build && pnpm preview`) dengan `tests/e2e/csp-hydration.spec.ts`:

| Kondisi | `__vue_app__` | Request saat klik Masuk | Pelanggaran CSP |
| --- | --- | --- | --- |
| CSP ketat (`script-src 'self'`) | **false** | **0** | 7 |
| CSP berlaku (`+ 'unsafe-inline'`) | true | 1 | 0 |

Perbaikan: `script-src 'self' 'unsafe-inline'` dipakai di dev **dan**
produksi. XSS tetap ditahan oleh kanal lain: tidak ada `v-html`, tidak
ada HTML mentah dari pengguna, dan `default-src 'self'` masih membatasi
sumber skrip eksternal.

**Audit payload inline produksi**: hanya berisi `public` (supabaseUrl,
supabaseAnonKey, siteUrl). Tidak ada `service_role`, tidak ada
`sb_secret`. Anon key memang publik (sudah ada di bundle browser).

Test ini permanen dan berjalan bila `E2E_BASE_URL_PRODUCTION` diisi, jadi
CSP tidak bisa dipersempit lagi tanpa membuat test gagal lebih dulu.

### Diperbaiki: backup gagal senyap 6 hari, kini ber-alarm dan diuji restore
### Diperbaiki: backup gagal 6 hari berturut-turut tanpa alarm

Ditemukan 2026-12-05: workflow `backup` **tidak pernah berhasil sekali
pun** sejak pertama dijadwalkan (2026-11-28 s.d. 2026-12-05, 6 run, semua
merah), dan tidak ada yang tahu.

**Akar masalah**:

1. Pemeriksaan secrets (`R2_*` kosong) diletakkan **sebelum** keep-alive,
   jadi `select 1` tidak pernah dieksekusi. Supabase Free mem-pause
   project setelah 7 hari tanpa aktivitas; kita satu hari lagi dari situs
   mati total.
2. Tidak ada notifikasi kegagalan.

**Perbaikan** (`.github/workflows/backup.yml` ditulis ulang):

| Perbaikan | Bukti |
| --- | --- |
| Keep-alive jalan paling awal, dua jalur | REST `curl` ke view publik: status 200 (diuji live) |
| Backup selalu diarsipkan sebagai artifact GitHub | tidak lagi tergantung R2 |
| Arsip diverifikasi sebelum unggah (`pg_restore --list`, tabel inti wajib ada) | logika diuji positif + negatif |
| Kegagalan membuka issue otomatis | satu issue, diperbarui pada kegagalan berikutnya |
| `SUPABASE_URL` + `SUPABASE_ANON_KEY` diisi sebagai secret | anon key memang publik; keep-alive kini bisa jalan |

### Ditambah: uji restore bulanan otomatis

`.github/workflows/restore-drill.yml`: unduh artifact dump terbaru yang
sukses, restore ke Postgres 17 sementara, periksa setiap tabel inti bisa
dibaca, dana tidak nol, tidak ada transaksi yatim, dan `sum(amount)` bisa
dihitung. Gagal membuka issue. Logika verifikasi diuji tanpa Docker
(`tests/db/restore-verify.test.ts`, 3 test).

Sebelum ini, "backup ada" adalah asumsi: tidak ada restore yang pernah
dijalankan.

### Diuji

| Pemeriksaan | Hasil |
| --- | --- |
| YAML kedua workflow | valid, langkah sesuai urutan |
| REST keep-alive dengan anon key | 200, data terbaca (live) |
| Logika verifikasi arsip (positif/negatif) | tabel inti terdeteksi, arsip tanpa `transactions` ditolak |
| `tests/db/restore-verify.test.ts` | 3/3 hijau (menolak DB kosong, menerima DB berisi, deteksi transaksi yatim) |
| Secrets | `SUPABASE_URL`, `SUPABASE_ANON_KEY` terpasang |
| Workflow backup dijalankan sungguhan di GitHub | keep-alive hijau, dump gagal dengan pesan jelas, **issue "Backup database gagal" terbuka otomatis**, run kedua memperbarui issue yang sama (bukan duplikat) |
| Langkah penutup issue saat sukses | ditambahkan; alarm yang tidak pernah padam akan diabaikan |
| `gh run list --workflow ci` setelah push | sukses (typecheck `--build` bersih) |

**Yang belum**: `SUPABASE_DB_URL` belum diisi (butuh DB password dari
dashboard Supabase), jadi dump sungguhan belum dibuat di runner. Keep-alive
tetap jalan lewat REST (200, terverifikasi), dan kegagalan dump kini
ber-alarm, bukan senyap.

### Diperbaiki: `SUPABASE_DB_URL` diisi dengan secret key, bukan URI

Setelah `SUPABASE_DB_URL` diisi dan backup dijalankan, `pg_dump` gagal
dengan "connection to server on socket ... No such file or directory".
Diagnosa (workflow sekali pakai yang sudah dihapus) menunjukkan nilainya
adalah `sb_secret_...` sepanjang 41 karakter: **secret key project**,
bukan connection string. `pg_dump` memperlakukan argumen non-URI sebagai
nama database lalu konek ke socket lokal.

Perbaikan:

| Perbaikan | Bukti |
| --- | --- |
| Preflight bentuk URI di workflow backup | menolak nilai non-URI sebelum `pg_dump`, pesan menyebut apa yang benar |
| Preflight spasi/baris baru | menolak nilai dengan whitespace |
| RUNBOOK: tabel nilai dashboard yang mudah tertukar | anon/publishable vs service/secret vs connection string |
| Secret salah dihapus | `SUPABASE_DB_URL` dihapus dari repo secrets |

**Tindakan keamanan**: nilai `sb_secret_...` yang sempat ter-paste
sebaiknya **dirotasi** di Supabase Dashboard → Settings → API. Nilai itu
tidak pernah masuk repo, log penuh, atau artifact (diagnostik hanya
mencetak 13 karakter pertama dan panjangnya), tetapi rotasi tetap
disarankan karena nilainya salah tempat.

**Belum**: dump sungguhan masih menunggu `SUPABASE_DB_URL` berisi
connection string URI yang benar.

### Diperbaiki: CI menangkap empat error tipe yang lolos lokal

`vue-tsc --build` (dipakai CI) menemukan empat error yang tidak muncul di
`vue-tsc --noEmit` yang saya jalankan manual: dua set typecheck berbeda.

| Error | Perbaikan |
| --- | --- |
| `NavIcon` tidak memuat `zakat`/`import` | tipe di `FloatingNav.vue` dilengkapi |
| `period` bisa null di cabang else-if distribusi | cek eksplisit |
| `Content-Length` harus number, bukan string | `bytes.byteLength` tanpa `String()` |
| `buildXlsx` tidak bisa menerima sheet tipe baris berbeda | `XlsxColumn.value` jadi method signature (bivarian), `buildXlsx` menerima `XlsxSheet<unknown>[]`; tanpa cast |

Pelajaran proses: `package.json` sudah punya skrip `typecheck` yang memakai
`--build`. Yang saya jalankan manual `--noEmit`. Selanjutnya selalu pakai
skrip yang sama dengan CI, karena dua jalur itu tidak setara.

### Ditambah: test yang membuktikan angka laporan benar
### Ditambah: test yang membuktikan angka laporan benar

Test yang tadinya tidak ada: **laporan publik dicocokkan dengan hitungan
manual**, bukan hanya "halaman tampil tanpa galat".

| Langkah | Bukti |
| --- | --- |
| Transaksi baru dibuat lewat API (3 masuk, 1 keluar, angka tidak bulat) | sengaja `137500 + 82500 + 64000` supaya salah satuan terlihat |
| Hitung manual dari daftar transaksi admin | sumber kedua selain snapshot |
| Tutup buku + terbitkan | snapshot dibuat database |
| Bandingkan laporan publik dengan hitungan manual | sama persis |
| Aritmetika saldo | `awal + masuk − keluar = akhir` |
| Halaman `/laporan/[bulan]` | menampilkan angka yang sama, terformat |

`tests/e2e/report-match.spec.ts`. Bulan unik per run (slot 96 bulan dari
epoch), karena B3 mengunci transaksi di bulan yang sudah ditutup
permanen; dua run berurutan terverifikasi lolos.

### Diperbaiki: tombol "Catat transfer" disabled saat modal dibuka

`openTransfer()` tidak mengisi `fromFundId`/`toFundId`, sehingga kedua
select kosong dan tombol submit disabled sampai pengguna memilih manual.
Ditemukan saat menulis test transfer: modal terbuka tapi tidak bisa
dikirim. Sekarang kedua select diisi dua dana pertama yang berbeda, dan
isian nominal/keterangan dikosongkan setiap kali modal dibuka.

`tests/e2e/transfer.spec.ts` membuktikan kedua kaki transfer muncul di
daftar dengan jenis keluar/masuk dan nominal sama. Terverifikasi live:
setiap `transfer_id` punya tepat 2 kaki dengan nominal identik (B5).

### Diuji

| Pemeriksaan | Hasil |
| --- | --- |
| `pnpm exec playwright test` | 23/23 hijau (2 test baru: cocok angka laporan, transfer UI) |
| `pnpm vitest run` | 173/173 |
| Laporan vs hitung manual | sama persis (live) |
| Transfer | 2 kaki, nominal sama (live) |
| `vue-tsc`, `lint`, `build` | bersih |

### Ditambah: P1 lengkap (impor, ekspor XLSX, galeri, cetak A4)
### Ditambah: P1 lengkap (impor, ekspor XLSX, galeri, cetak A4)

| Berkas | Isi |
| --- | --- |
| `shared/csv-parse.ts` | baru: parser CSV RFC 4180, deteksi pemisah `;`/`,`, BOM, kutip ganda, baris baru dalam sel |
| `shared/import-mapping.ts` | baru: tebak peran kolom dari header ID/EN, normalisasi tanggal dan arah, validasi per baris, kunci dedup |
| `shared/gsheet-url.ts` | baru: normalisasi URL Google Sheets, allowlist host, tolak http dan pola salah (pencegahan SSRF) |
| `shared/xlsx.ts` | baru: pembentuk XLSX tanpa dependensi (ZIP + XML), sel angka, escape XML, banyak sheet |
| `server/api/admin/import/index.post.ts` | baru: pratinjau dan commit impor, dedup ke DB dan dalam batch, catat `import_batches`, tanpa membuat dana/kategori |
| `server/api/admin/export/xlsx.get.ts` | baru: sheet Ringkasan + Transaksi, nominal sebagai angka |
| `server/api/public/gallery.get.ts` | baru: daftar foto galeri publik |
| `supabase/migrations/20261129050315_attachment_gallery_flag.sql` | baru: kolom `is_gallery`, view `v_public_gallery` |
| `app/pages/admin/import.vue` | baru: unggah CSV atau URL Sheets, pratinjau pemetaan dan galat per baris, commit |
| `app/pages/galeri.vue` | baru: grid foto kegiatan |
| `app/pages/admin/export.vue` | tombol Unduh XLSX |
| `app/pages/admin/transactions.vue` | tombol "Tampilkan di galeri" per lampiran |
| `app/pages/laporan/[month].vue` | seksi penyaluran zakat, tombol Cetak, stylesheet A4 lengkap |
| `app/layouts/admin.vue`, `default.vue` | nav Impor, galeri di panel Lainnya |
| `app/components/AppIcon.vue` | ikon `import` |

#### Impor

Dua langkah: pratinjau (`commit=false`) mengembalikan pemetaan, ringkasan,
dan galat per baris; commit menyimpan baris valid sebagai **draft** dan
mencatat `import_batches` dengan `error_log`. Yang **tidak** dilakukan:
membuat dana atau kategori otomatis, karena itu cara tercepat
mengacaukan laporan (SPEC §8.1).

Dedup: `(tanggal, nominal, dana, keterangan ternormalisasi)` dibandingkan
dengan database **dan** di dalam batch. Impor ulang berkas yang sama
menghasilkan 0 valid, N duplikat (terverifikasi E2E).

Google Sheets: hanya `https://docs.google.com/spreadsheets/d/{id}`,
`redirect: 'manual'`, timeout 10 detik, batas 5 MB. Redirect ke host lain
ditolak, bukan diikuti.

#### Ekspor XLSX

Dibentuk `shared/xlsx.ts` (ZIP + XML, tanpa SheetJS) karena aturan
§3.4.4 melarang dependensi yang membengkakkan bundle tanpa alasan.
Terverifikasi dengan `python3 zipfile` (`testzip()` OK) dan parser XML:
semua entri valid, dua sheet, angka sebagai `<v>` bukan teks.

#### Galeri

Foto bukti **tidak** otomatis masuk galeri. Bendahara menandai per foto
(`is_gallery`), dan foto baru tampil setelah transaksinya terbit dan
redaksinya selesai. View `v_public_gallery` menyaring ketiganya.

#### Cetak A4

`@page { size: A4; margin: 16mm 14mm }`, navigasi/header/tombol
disembunyikan saat cetak, baris tabel tidak terpotong antar halaman.
PDF dibuat dari dialog cetak browser (aturan §3.4.3: ekspor berat di
klien). Terverifikasi: `page.pdf()` menghasilkan MediaBox
595,92 × 842,88 pt = A4.

### Diuji: P1

| Pemeriksaan | Hasil |
| --- | --- |
| `pnpm vitest run` | 173/173 hijau (42 test baru: CSV parse 12, import mapping 22, XLSX 7, galeri RLS 1) |
| `pnpm exec playwright test` | 19/19 hijau (galeri, impor, zakat, admin, publik) |
| Impor CSV nyata | 4 baris → 2 valid, 2 bermasalah dengan pesan jelas; commit 2 draft; impor ulang 0 valid / 2 duplikat |
| `import_batches` | tercatat: `uji.csv / csv / 4 / 2 / 2` |
| XLSX | `zipfile.testzip()` OK, dua sheet, XML valid |
| URL Sheets berbahaya | `evil.example`, `docs.google.com.evil.example`, `http://`, path salah: semua ditolak |
| PDF A4 | MediaBox 595,92 × 842,88 pt |
| Galeri publik | 0 sebelum terbit, 1 sesudah, tanpa nama/angka keuangan |
| Galeri 320/390/1440px | tanpa overflow, 2/2/4 kolom, nav 56px |
| `vue-tsc`, `lint`, `build` | bersih |
| `grep service_role .output/public/` | kosong |

### Ditambah: modul mustahik dan penyaluran zakat (P1)
### Ditambah: modul mustahik dan penyaluran zakat (P1)

| Berkas | Isi |
| --- | --- |
| `supabase/migrations/20261129034011_nik_key_helper.sql` | baru: helper enkripsi NIK tanpa jalur cadangan teks, kunci dibaca dari `private.nik_key` |
| `supabase/migrations/20261129034012_nik_key_seed_supabase.sql` | baru: tabel `private.nik_key` + seed acak 32 byte (hanya Supabase) |
| `supabase/migrations/20261129035516_mustahik_secure_rpc.sql` | baru: `insert_mustahik_secure`, `update_mustahik_secure`, `read_mustahik_nik`, hanya service_role |
| `shared/zakat-schemas.ts` | baru: skema zod mustahik, NIK 16 digit, distribusi, label 8 asnaf |
| `server/api/admin/mustahik/index.get.ts` | baru: daftar mustahik + total penyaluran per orang, tanpa NIK |
| `server/api/admin/mustahik/index.post.ts` | baru: tambah mustahik lewat RPC, NIK dienkripsi di database |
| `server/api/admin/mustahik/[id].patch.ts` | baru: ubah mustahik, NIK kosong menghapus |
| `server/api/admin/mustahik/[id]/nik.get.ts` | baru: baca NIK satu orang, `no-store` |
| `server/api/admin/distributions/index.get.ts` | baru: daftar penyaluran dengan filter dana/bulan |
| `server/api/admin/distributions/index.post.ts` | baru: catat penyaluran, periode dicari/dibuat, asnaf dari mustahik |
| `app/pages/admin/zakat.vue` | baru: halaman mustahik + penyaluran, modal tambah/ubah, NIK tertutup |
| `app/components/AppIcon.vue` | ikon `zakat` |
| `app/layouts/admin.vue` | tujuan nav `Zakat` |
| `server/api/public/report.get.ts` | laporan bulanan menyertakan penyaluran per asnaf |
| `app/pages/laporan/[month].vue` | seksi "Penyaluran zakat" dikelompokkan per asnaf, tanpa nama |
| `i18n/locales/id.json`, `en.json` | kunci `report.zakat_*` |
| `tests/e2e/zakat.spec.ts` | baru: 5 test berurutan (login, halaman, tambah+NIK, penyaluran, keluar) |
| `tests/db/mustahik.test.ts` | 2 test NIK baru, 1 test view publik per periode |

Alur: bendahara menambah mustahik (NIK opsional, 16 digit), mencatat
penyaluran dengan memilih dana zakat dan mustahik. Trigger database
membuat satu transaksi `expense` di dana zakat dengan kategori
"Penyaluran Zakat", jadi laporan penyaluran dan laporan kas tidak bisa
berbeda (B4). Laporan bulanan publik menampilkan ringkasan per asnaf
tanpa nama penerima.

### Diperbaiki: NIK tersimpan sebagai teks terbalik, bukan terenkripsi

Dua kesalahan berlapis membuat `private.encrypt_nik()` tidak pernah
mengenkripsi apa pun, lalu gagal **tanpa error**:

1. `pgp_sym_encrypt` dipasang Supabase di skema `extensions`, sedangkan
   `search_path` fungsi hanya `public, pg_temp`. Fungsinya tidak
   ditemukan, `exception when undefined_function` menangkapnya, lalu
   jatuh ke cadangan `convert_to(reverse(nik))`.
2. `current_setting('app.nik_key')` tidak pernah di-set kode mana pun,
   jadi kunci enkripsi NULL.

Terverifikasi live 2026-11-29: `encrypt_nik('1234567890123456')`
menghasilkan byte `"6543..."` yang bisa dibalik siapa pun.

Perbaikan: `search_path` memuat `extensions`, kunci disimpan di
`private.nik_key` (di-revoke dari semua role aplikasi), dan **tidak ada
lagi jalur cadangan**: kunci kosong membuat insert ditolak. Round-trip
terverifikasi live (`decrypt(encrypt(x)) = x`), dan NIK tersimpan 82 byte
biner, bukan teks.

### Diperbaiki: saldo negatif memakai hyphen, bukan minus tipografis

Dana zakat bisa bersaldo negatif (penyaluran melebihi dana masuk; B6
melarang `amount` negatif, bukan saldo). `formatIDR` mengembalikan
`-Rp 250.000` dengan hyphen ASCII, tidak konsisten dengan daftar
transaksi yang memakai `−` (U+2212, DESIGN §6 butir 5). Kini setiap
tanda minus dari `Intl` diganti minus tipografis, dengan test.

### Diuji: modul zakat

| Pemeriksaan | Hasil |
| --- | --- |
| `pnpm vitest run` | 131/131 hijau |
| `pnpm exec playwright test` | 16/16 hijau (6 publik, 5 admin, 5 zakat) |
| NIK di database dev | 82 byte biner, tidak memuat digit NIK (live) |
| Round-trip enkripsi | `decrypt(encrypt(x)) = x` (live, lewat fungsi definer sementara yang sudah dihapus) |
| Anon baca `mustahik`/`distributions` | `permission denied` (live) |
| Anon panggil RPC mustahik | tidak bisa (hanya service_role) |
| Penyaluran di laporan publik | tampil hanya setelah periode terbit, tanpa nama mustahik (live) |
| `pnpm exec vue-tsc`, `pnpm lint`, `pnpm build` | bersih |
| `grep -r "service_role" .output/public/` | kosong |

### Ditambah: lampiran bukti transaksi lengkap dari unggah sampai terbit

| Berkas | Isi |
| --- | --- |
| `supabase/migrations/20261128224735_receipts_bucket_storage.sql` | baru: bucket privat `receipts`, batas 5 MB, mime WebP/JPEG/PNG, policy tulis admin dan baca publik |
| `supabase/migrations/20261128231032_attachment_read_policy_fix_storage.sql` | baru: policy baca memakai fungsi `private.attachment_is_public()` security definer |
| `app/utils/image.ts` | baru: kompresi di browser (canvas, asli 1600px WebP q0.8, thumbnail 480px q0.6), EXIF hilang di canvas |
| `server/api/admin/transactions/[id]/attachments.post.ts` | baru: unggah multipart, validasi magic bytes (bukan Content-Type), batas 3 lampiran per transaksi, path `{yyyy}/{uuid}.{ext}` |
| `server/api/admin/transactions/[id]/attachments.get.ts` | baru: daftar lampiran satu transaksi |
| `server/api/admin/transactions/[id]/attachments/[attachmentId].patch.ts` | baru: ubah redaction_status (`pending`/`redacted`/`no_pii`) |
| `server/api/admin/transactions/[id]/attachments/[attachmentId].delete.ts` | baru: hapus lampiran, trigger B7 menolak bila bukti terakhir wajib |
| `server/api/admin/transactions/[id]/attachments/[attachmentId].get.ts` | baru: baca isi lampiran untuk editor blur (no-store) |
| `server/api/admin/transactions/[id]/attachments/[attachmentId]/replace.post.ts` | baru: ganti isi berkas dengan hasil blur, path tidak berubah |
| `server/api/public/attachments/[attachmentId].get.ts` | baru: gambar publik, hanya lampiran transaksi terbit yang bukan `pending`, cache 1 hari |
| `server/api/public/transactions.get.ts` | daftar publik kini menyertakan `attachmentIds` dari view publik |
| `server/api/cron/maintenance.get.ts` | baru: cron harian, kunci `NUXT_CRON_SECRET`, menghitung lampiran `pending` lebih dari 7 hari dan periode tanpa snapshot |
| `app/components/BlurEditor.vue` | baru: editor blur di canvas, sapuan mempixelkan area PII dari gambar asal, ekspor WebP |
| `app/pages/admin/transactions.vue` | modal "Bukti": daftar lampiran, unggah, blur, hapus; daftar transaksi punya hitung lampiran |
| `app/pages/transaksi.vue` | thumbnail bukti di ledger publik, asli saat diklik |
| `i18n/locales/id.json`, `en.json` | kunci baru `ledger.receipt` |

Alur: bendahara memilih foto, browser mengompresi menjadi WebP dan
membuang EXIF, server memvalidasi magic bytes dan batas ukuran, berkas
masuk bucket privat dengan nama tak terduga, lampiran berstatus
`pending` (tidak terbit). Bendahara menyapu blur pada nama/nomor
rekening di editor, lalu menandai `redacted` atau `no_pii`. Setelah
transaksi diterbitkan, lampiran tampil di ledger publik sebagai
thumbnail dan gambar asli saat diklik.

### Diperbaiki: close_period dan publish_period bisa dipanggil anon

`close_period(uuid)` dan `publish_period(uuid)` dibuat security definer
tanpa REVOKE, jadi PUBLIC memegang EXECUTE dan siapa pun bisa
memanggilnya langsung ke PostgREST. Ditemukan pada pentest 2026-11-29
(pesan 409 "periode tidak ditemukan" berarti fungsi dieksekusi).
Diperbaiki lewat `revoke ... from public` di migrasi
`20261128224044_rpc_permissions.sql`; grant per-role saja tidak cukup
karena haknya datang dari PUBLIC. Layanan server tetap memanggil RPC
sebagai service role setelah admin-guard.

### Diperbaiki: policy baca storage menolak semua anon

Policy `receipts_public_read` membaca tabel `attachments` dan
`transactions` dari konteks anon yang di-revoke, jadi evaluasi policy
sendiri gagal dan tidak ada objek yang bisa dibaca. Fungsi
`private.attachment_is_public()` security definer menyelesaikannya.

### Diperbaiki: tiga bug yang ditemukan oleh E2E

Ketiganya tidak tertangkap unit test maupun pemeriksaan manual karena
hanya muncul pada halaman yang benar-benar berjalan di browser.

| Bug | Gejala | Perbaikan |
| --- | --- | --- |
| CSP `script-src 'self'` di dev memblokir script inline hidrasi Nuxt | semua form mati: klik submit tidak memicu request apa pun | `script-src` ditambah `'unsafe-inline'` khusus `NODE_ENV=development`; produksi tetap ketat |
| CSP produksi tanpa `'unsafe-inline'` memblokir hidrasi di produksi (2026-12-05) | login produksi mati total; dev normal karena cabangnya sudah longgar | produksi memakai kebijakan yang sama dengan dev: `script-src 'self' 'unsafe-inline'`, alasan tertulis di `nuxt.config.ts` |
| Endpoint gambar mengembalikan `Blob` | h3 tidak men-serialisasi Blob: `/api/admin/.../attachments/[id]` dan `/api/public/attachments/[id]` mengembalikan kosong, gambar tidak termuat, canvas editor tetap 300x150 | dikembalikan sebagai `Uint8Array` dengan `Content-Length` eksplisit |
| Rate limit login tidak pernah direset | pengguna sah kena 429 setelah 10 login berhasil dalam 15 menit (mis. pengujian) | `resetRateLimit()` dipanggil setelah login berhasil; percobaan gagal tetap dihitung |
| `setPointerCapture` melempar di editor blur | sapuan tidak tercatat bila capture gagal | capture dibungkus try/catch; sapuan jalan tanpa capture |
| Sapuan sebelum gambar termuat hilang | tombol "Sudah diblur" menolak dengan "Belum ada area yang diblur" | `imageReady` mencegah sapuan sebelum `img.onload`, canvas ditandai `aria-busy` |

### Ditambah: E2E Playwright

| Berkas | Isi |
| --- | --- |
| `playwright.config.ts` | baru: memakai Chrome for Testing yang sudah ada di cache Playwright, viewport 390px default |
| `tests/e2e/public.spec.ts` | baru: 6 test halaman publik (beranda, transaksi, laporan, donasi, dana, versi Inggris) |
| `tests/e2e/admin-flow.spec.ts` | baru: 5 test berurutan (login, tambah transaksi, unggah+blur+terbit, periode, keluar) dengan satu context agar cookie sesi bertahan |
| `tests/e2e/fixtures/receipt.png` | baru: PNG 800x600 untuk uji unggah |
| `package.json` | skrip `test:e2e` |

Kredensial dari `E2E_ADMIN_EMAIL` dan `E2E_ADMIN_PASSWORD`; tanpa
keduanya test admin dilewati, bukan gagal.

### Diuji: RLS dengan klien anon

| Pemeriksaan | Hasil |
| --- | --- |
| `pnpm vitest run` | 128/128 hijau, termasuk 3 test RLS anon baru: tulis tabel ditolak, lampiran/mustahik/profiles tidak terbaca, view publik cocok dengan aturan yang sama |
| Anon RPC close/publish | 401 `permission denied for function` (live, Supabase dev) |
| Anon baca tabel mentah | ditolak (live) |
| Anon unduh objek terdaftar terbit | 200 WebP (live) |
| Anon unduh objek tak terdaftar | ditolak (live) |
| Alur unggah-blur-terbit di browser | draft + lampiran pending, blur area PII, terbit, thumbnail tampil di `/transaksi` |
| `vue-tsc --noEmit`, `pnpm lint`, `pnpm build` | bersih |
| `pnpm exec playwright test` | 11/11 hijau (6 publik, 5 admin berurutan) |
| `grep -r "service_role" .output/public/` | kosong |
| Tata letak `/transaksi` pada 320/390/1440px | tanpa overflow horizontal, nav 56px |

### Diperbaiki: sisa temuan pentest 2026-11-29

| Temuan | Perbaikan |
| --- | --- |
| Header keamanan dan CSP tidak ada | `routeRules['/**'].headers` di `nuxt.config.ts`: `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, dan CSP `default-src 'self'` (terverifikasi lewat `curl -D -`) |
| Origin guard jatuh ke Host header | `server/middleware/admin-guard.ts` gagal keras (503) bila `NUXT_PUBLIC_SITE_URL` kosong, tidak lagi memakai `https://${host}` yang dikirim pemanggil |
| Pesan galat Supabase bocor ke publik | lima route `server/api/public/*` kini mencatat galat di server dan mengembalikan pesan generik |
| Kaki transfer bisa yatim | migrasi `20261128230000_create_transfer_pair.sql`: RPC security definer yang menginsert kedua kaki dalam satu transaksi; `server/api/admin/transfer.post.ts` memanggilnya. Teruji live: transfer berhasil, kategori idempoten, nominal negatif ditolak |
| `create_transfer_pair` bisa dipanggil anon | migrasi `20261128230100_rpc_anon_execute.sql`: revoke dari `anon`/`authenticated` (Supabase default privileges memberi EXECUTE per-role, bukan lewat PUBLIC). Live: 42501 permission denied |
| `/api/public/donate` 500 | migrasi `20261128230200_bank_accounts_sort_order.sql`: view `v_public_bank_accounts` kini mengekspos `sort_order`. Live: 200 |
| Enumerasi akun di login | kredensial benar tapi bukan admin kini balas 401 dengan pesan yang sama seperti kredensial salah |

### Diperbaiki: penutupan seluruh celah pentest (putaran kedua)

| Temuan | Perbaikan |
| --- | --- |
| Sesi admin putus tiap jam meski refresh cookie ada | `server/api/auth/refresh.post.ts` baru: perpanjang sesi dari refresh cookie dengan rotasi cookie, origin dicek manual (route di luar guard `/api/admin/**`). Live: 200, origin asing 403, tanpa cookie 401, sesi tetap hidup setelah rotasi. `app/plugins/admin-session.ts` memperpanjang otomatis tiap 50 menit selama di halaman admin |
| Login tanpa batas tebakan | `server/utils/rate-limit.ts` baru: 10 percobaan per 15 menit per IP (in-memory, tanpa dependensi). Live: percobaan ke-11 ke atas dapat 429. Verifikasi awal: 15 percobaan langsung ke Supabase masih 400, jadi lapisan sendiri memang perlu |
| Kolom audit `ip`/`user_agent` selalu NULL | migrasi `20261128230300_audit_drop_unfilled_columns.sql`: kolom dihapus. Trigger database tidak bisa melihat header HTTP dan tidak ada jalur yang mengisinya; kolom kosong menjanjeungkan jejak yang tidak ada |
| Cron secret dibandingkan string biasa | `server/api/cron/maintenance.get.ts` memakai `timingSafeEqual`. Live: tanpa secret 401, secret salah 401 |
| B7 bisa dilewati dengan lampiran pending | migrasi `20261128230400_b7_receipt_must_be_public.sql`: `assert_receipt_present` kini hanya menghitung lampiran yang bukan `pending`. Sebelumnya transaksi di atas Rp1.000.000 bisa diterbitkan dengan satu-satunya lampirannya masih pending, dan view publik (yang menyaring pending) menampilkan laporan tanpa bukti. Live: publish dengan lampiran pending ditolak 422, setelah `no_pii` publish berhasil dan gambar terbaca publik |

### Audit fitur lampiran (dibangun 2026-11-29, diperiksa ulang)

Alur unggah-blur-terbit diverifikasi end-to-end dengan berkas sungguhan:
magic bytes menolak PNG palsu (415), unggahan sah masuk sebagai
`pending`, lampiran pending tidak terbaca publik (404), transaksi di
atas 1jt tanpa bukti publik ditolak trigger, setelah ditandai `no_pii`
terbit dan gambarnya terbaca publik (200). Tanpa sesi, unggah ditolak
401.

### Diperbaiki: RangeError "Invalid time value" pada label bulan

`year_month` di database bertipe `date` ("2026-11-01") tetapi semua
`monthLabel` menambahkan "-01" lagi menjadi "2026-11-01-01", sehingga
dasbor admin melempar RangeError begitu ada periode terbuka. Diperbaiki
lewat `shared/year-month.ts`: menerima "YYYY-MM" maupun "YYYY-MM-DD",
mengembalikan null untuk input tidak sah (bukan melempar). Dipakai di
dasbor admin, halaman periode, daftar laporan publik, laporan bulanan,
halaman dana, dan TrendChart.

### Ditambah: CRUD admin lewat modal

| Berkas | Isi |
| --- | --- |
| `app/components/KmModal.vue` | baru: modal `role="dialog"`, tutup via Escape, klik backdrop, dan tombol tutup; fokus masuk ke field pertama saat buka |
| `app/pages/admin/funds.vue` | tambah/ubah dana dan kategori lewat modal; tombol aksi pindah ke atas daftar |
| `app/pages/admin/transactions.vue` | tambah transaksi lewat modal ("Simpan dan tambah lagi" membuka modal baru dengan dana/kategori tetap terpilih); daftar punya aksi Ubah, Terbitkan, Hapus (modal konfirmasi), dan modal Transfer antar dana |
| `server/api/admin/categories/[id].patch.ts` | baru: ubah kategori (nama, aktif/nonaktif) sesuai `updateCategorySchema` yang sudah ada |
| `server/api/admin/transactions/index.get.ts` | daftar admin menyembunyikan transaksi yang sudah di-soft-delete (`deleted_at`) |

Endpoint transfer (`/api/admin/transfer`) sebelumnya sudah ada tapi belum
punya UI; kini dipanggil dari modal. Transfer tercatat sebagai dua baris
dengan `transfer_id` sama (B5), diverifikasi lewat browser: kaki keluar
dan masuk tampil di daftar masing-masing dana.

### Diubah: redesign UI (18 berkas app/, tanpa perubahan skema atau API)

| Berkas | Isi |
| --- | --- |
| `app/assets/css/main.css` | kelas komponen bersama (`km-*`) dari token yang ada; nav melayang |
| `app/components/AppIcon.vue` | baru: satu set ikon monoline SVG, `currentColor` |
| `app/components/FloatingNav.vue` | baru: nav bawah melayang, tampil hanya saat pengguna diam 600ms, sembunyi saat field difokuskan |
| `app/layouts/default.vue` | sidebar statis di 1024px ke atas, kepala ringkas + nav melayang di bawahnya |
| `app/pages/index.vue` | saldo total sebagai angka utama, saldo per dana jadi daftar bergaris |
| `app/pages/transaksi.vue` | daftar berlabel di bawah 768px dengan tanda minus tipografis untuk pengeluaran |
| `app/pages/donasi.vue` | rekening tampil seperti dicetak: serif besar, garis pemisah |
| `app/pages/laporan/index.vue` | daftar bulan bergaris dengan status terbit berlabel |
| `app/pages/laporan/[month].vue` | saldo akhir naik jadi tokoh utama halaman (DESIGN §5) |
| `app/pages/dana/[code].vue` | saldo besar di atas, seksi dipisah garis |
| `app/pages/admin/*` | dasbor, transaksi (tombol simpan lengkat), dana, periode, ekspor, login mengikuti kelas yang sama |

Semua perubahan hanya tata letak dan kelas; data, locale keys yang ada,
dan alur tidak berubah. Tanda pengeluaran memakai `−` tipografis, bukan
hanya warna (DESIGN §6 butir 5). Publik memakai navbar atas di 1024px
ke atas; admin memakai sidebar statis dari 768px ke atas dan nav bawah
melayang di bawahnya, dengan panel "Lainnya" untuk tujuan kelima karena
320px hanya muat 4 item berlabel. Halaman login berdiri sendiri di
tengah, tanpa shell.

Diverifikasi: `vue-tsc --noEmit` bersih, `pnpm lint` bersih, `pnpm vitest
run` 126/126 hijau, `pnpm build` sukses, tanpa `service_role` di
`.output/public/`. Pemeriksaan tata letak lewat DOM (model tanpa input
gambar) pada 320/390/1440px untuk 12 halaman: tanpa overflow horizontal,
nav 56px radius 16px blur dengan fallback solid, tidak menutupi konten,
sembunyi saat scroll dan saat field difokuskan, sidebar tampil di 1440px,
target sentuh ≥44px, font input 16px, login terpusat di ketiga lebar.
Screenshot dipindai piksel: 0,3-0,4% di luar palet, semua campuran alpha
`forest` 12% (status aktif nav) dan anti-aliasing.

---

## [1.5.0] - 2026-11-29

Ekspor CSV dan JSON penuh.

### Ditambahkan

| Berkas | Isi |
| --- | --- |
| `shared/csv.ts` | pembentuk CSV murni, nama berkas aman |
| `server/api/admin/export/csv.get.ts` | CSV transaksi, filter dana dan rentang tanggal |
| `server/api/admin/export/json.get.ts` | 12 tabel domain dalam satu berkas |
| `app/pages/admin/export.vue` | halaman ekspor |
| `tests/server/csv.test.ts` | 16 uji pembentuk CSV |

### Keputusan yang dijaga

1. **BOM UTF-8 di awal berkas.** Tanpa itu Excel lokal membaca rupiah dan tanggal sebagai teks rusak.
2. **Pemisah `;` sebagai bawaan.** Excel dengan locale Indonesia memperlakukan koma sebagai desimal; koma tetap tersedia untuk alat lain.
3. **Nominal sebagai angka bulat tanpa pemisah ribuan**, supaya bisa dijumlahkan di Excel, bukan dibaca sebagai teks.
4. **CSV injection diblokir.** Sel yang diawali `=`, `+`, `-`, atau `@` diberi apostrof. Deskripsi transaksi bisa diisi admin, dan tanpa guard Excel akan mengeksekusi `=cmd|...` sebagai formula.
5. **JSON penuh memuat 12 tabel**, sebagai janji anti-lock-in (SPEC §8.2). `nik_encrypted` dikirim dalam bentuk terenkripsi; tanpa kunci isinya tidak terbaca, dan itu disengaja.
6. **CSV memuat `donor_name`** karena ini ekspor admin, dan halaman memperingatkan agar berkasnya tidak dibagikan.

### Diverifikasi

| Perintah | Hasil nyata |
| --- | --- |
| `pnpm test` | 126 lulus (16 uji CSV baru) |
| `pnpm exec vue-tsc --build --force` | exit 0 |
| `pnpm lint` | exit 0 |
| `pnpm build` | sukses, 12,2 detik |
| `/admin/export` tanpa sesi | 200 dengan shell admin, nav memuat Ekspor |
| `/api/admin/export/csv` dan `/json` tanpa sesi | 401 |

### Belum diverifikasi

1. **Ekspor belum pernah menghasilkan berkas berisi data nyata** (menunggu Supabase).
2. **XLSX dan PDF belum ada.** Keduanya diproduksi di klien (AGENTS §3.4 butir 3); belum ditulis.
3. **Impor belum ada**, termasuk pemetaan kolom dan pratinjau. Itu pekerjaan besar berikutnya.

---

## [1.4.0] - 2026-11-29

Pengelolaan dana, pengaturan masjid, dan dasbor admin.

### Ditambahkan

| Berkas | Isi |
| --- | --- |
| `shared/fund-schemas.ts` | zod dana, kategori, pengaturan, rekening |
| `server/api/admin/funds/{index.post,[id].patch,all.get}.ts` | tambah/ubah dana, daftar lengkap termasuk nonaktif |
| `server/api/admin/categories/index.post.ts` | tambah kategori per dana |
| `server/api/admin/settings/{index.get,index.patch}.ts` | identitas masjid |
| `server/api/admin/dashboard.get.ts` | saldo, draft, periode terbuka, lampiran pending |
| `app/pages/admin/funds.vue` | dana + kategori, aktif/nonaktif |
| `app/pages/admin/settings.vue` | identitas masjid dan preferensi |
| `app/pages/admin/index.vue` | dasbor berisi data nyata |
| `app/layouts/admin.vue` | navigasi admin |
| `tests/server/fund-schemas.test.ts` | 23 uji kontrak |

### Perilaku

- Dana tidak dihapus, hanya dinonaktifkan, sehingga riwayat transaksi tetap utuh.
- Kategori "Saldo Awal" tetap dibuat otomatis oleh trigger saat dana dibuat; form hanya menambah kategori biasa.
- Kode dana divalidasi sebagai slug: huruf kecil, angka, tanda hubung tunggal. Ini yang menjaga URL publik tidak berubah bentuk.
- Dasbor menyebut hal yang menuntut tindakan: draft yang menghalangi tutup buku, lampiran yang belum diblur, periode terbuka.

### Diperbaiki

1. **Layout admin tidak pernah terpakai.** Tidak satu pun halaman admin memanggil `definePageMeta({ layout: 'admin' })`, sehingga halaman admin tampil dengan navigasi publik (Beranda/Laporan/Transaksi/Donasi) dan tanpa menu admin. Hanya terlihat saat halaman dijalankan.
2. **503 di halaman admin tampil sebagai galat**, tidak konsisten dengan halaman publik. Kini keadaan kosong dengan penjelasan penyiapan.
3. **`definePageMeta` di atas `import`** memicu `import/first`; dipindah setelah import.

### Diverifikasi

| Perintah | Hasil nyata |
| --- | --- |
| `pnpm test` | 110 lulus (23 uji baru) |
| `pnpm exec vue-tsc --build --force` | exit 0 |
| `pnpm lint` | exit 0 |
| `pnpm build` | sukses, 12,1 detik |
| `/admin`, `/admin/funds`, `/admin/settings`, `/admin/transactions`, `/admin/periods` | 200 dengan shell admin (menu Transaksi/Periode/Dana/Pengaturan) |
| `/admin/login` | 200 tanpa shell admin |
| `/` | 200 dengan navigasi publik |
| API admin tanpa sesi | 401; POST tanpa origin 403 |

### Belum diverifikasi

1. **Semua form ini belum pernah menulis ke Supabase.** Yang terbukti: validasi skema, guard, dan tata letak.
2. **Rekening donasi belum bisa ditambah dari UI.** Endpoint GET ada, POST belum; halaman Pengaturan hanya menampilkannya.
3. **Halaman admin belum dilihat di 320px dan 1440px oleh mata.**

---

## [1.3.0] - 2026-11-29

Halaman per dana dengan grafik tren, dan navigasi publik.

### Ditambahkan

| Berkas | Isi |
| --- | --- |
| `server/api/public/funds/[code].get.ts` | satu dana: saldo + riwayat 12 bulan dari snapshot |
| `app/components/TrendChart.vue` | grafik garis SVG murni, tanpa pustaka |
| `app/pages/dana/[code].vue` | saldo, akad, grafik, tabel riwayat |
| `app/layouts/default.vue` | navigasi publik + tombol ganti bahasa |

### Detail grafik

- SVG murni, tanpa pustaka (DESIGN §4.8 butir 3). Lebar 320px, diskalakan `w-full`.
- Sumbu Y selalu dari nol. Saldo bisa besar dan memangkas sumbu menyesatkan pembaca laporan keuangan sekaligus memicu label "skala tidak dari nol" (DESIGN §3.4 butir 3).
- Maksimum 6 label sumbu X; sisanya disembunyikan, bukan diputar (DESIGN §4.7 butir 3).
- Tabel alternatif disediakan dengan `sr-only` untuk pembaca layar (DESIGN §3.4 butir 4).
- Warna seri memakai `--color-forest` yang sudah lolos ambang 3:1.

### Diperbaiki

1. **`</header>` tanpa pembuka** di template halaman dana; parse template gagal.
2. **Variabel `span` tidak terpakai** di grafik; dihapus bersama logika min yang tidak lagi dipakai.
3. **503 di halaman dana tampil sebagai galat**, tidak konsisten dengan halaman publik lain. Kini keadaan kosong.

### Diverifikasi

| Perintah | Hasil nyata |
| --- | --- |
| `pnpm test` | 87 lulus |
| `pnpm exec vue-tsc --build --force` | exit 0 |
| `pnpm lint` | exit 0 |
| `pnpm build` | sukses, 12,2 detik |
| `nuxt preview`: `/`, `/laporan`, `/transaksi`, `/donasi`, `/dana/infaq`, `/en/dana/infaq` | 200 semua |
| Navigasi publik | tampil di semua halaman, tombol bahasa berpindah ID/EN |
| `design-lint.mjs` pada grafik dan halaman dana | `0 violation(s)` |
| anti-slop grep pada berkas baru | kosong |

### Belum diverifikasi

1. **Grafik belum pernah menggambar data nyata.** Dengan nol atau satu titik, grafik tidak dirender dan hanya tabel kosong yang tampil; itu perilaku yang ditulis, bukan yang diuji dengan angka.
2. **Grafik belum dilihat di 320px.** Tujuh label sudah dibatasi, tetapi tampilannya belum diperiksa mata.
3. **Navigasi bawah melayang belum dipasang.** Prototipe sudah diuji di sesi sebelumnya, integrasi ke layout Nuxt belum.
4. **`/galeri` belum ada** (P1, butuh lampiran kegiatan).

---

## [1.2.0] - 2026-11-29

M4 lanjutan: halaman transaksi publik dan donasi.

### Ditambahkan

| Berkas | Isi |
| --- | --- |
| `server/api/public/transactions.get.ts` | ledger terbit, filter dana/bulan, pagination |
| `server/api/public/donate.get.ts` | rekening aktif + kontak DKM |
| `app/pages/transaksi.vue` | ledger publik, filter dana, daftar berlabel di seluler |
| `app/pages/donasi.vue` | rekening dengan tombol salin, kontak |
| `tests/server/ledger-query.test.ts` | 5 uji batas bulan |

### Diperbaiki

1. **Rute `/transaksi` 404.** Halaman dinamai `transactions.vue`, menghasilkan `/transactions`, padahal SPEC §4 menetapkan `/transaksi`. Diganti nama.
2. **Keadaan "belum dikonfigurasi" tampil sebagai galat.** Env Supabase kosong memunculkan 503 dan halaman menyarankan "coba muat ulang", padahal itu bukan kerusakan. Kini 503 ditampilkan sebagai keadaan kosong dengan satu aksi.
3. **`nextMonth` bisa menghasilkan `undefined`.** Index array tanpa guard; kini angka divalidasi, format rusak dikembalikan apa adanya supaya filter tidak cocok.

### Diverifikasi

| Perintah | Hasil nyata |
| --- | --- |
| `pnpm test` | 87 lulus |
| `pnpm exec vue-tsc --build --force` | exit 0 |
| `pnpm lint` | exit 0 |
| `pnpm build` | sukses, 11,3 detik |
| `nuxt preview`: `/transaksi`, `/donasi`, `/en/*` | 200 semua, teks sesuai bahasa, keadaan kosong benar |

### Belum diverifikasi

1. **Ledger belum pernah menampilkan data nyata** (menunggu Supabase).
2. **Tombol salin rekening belum diuji di perangkat nyata.** Clipboard API butuh HTTPS atau localhost.
3. **Grafik 12 bulan, halaman `/dana/[code]`, `/galeri`, dan mustahik** belum ada (P1).

---

## [1.1.0] - 2026-11-28

Milestone **M4: tutup buku, periode admin, dan laporan publik ID/EN**.

### Ditambahkan

| Berkas | Isi |
| --- | --- |
| `server/api/admin/periods/close.post.ts` | tutup buku via `close_period()` |
| `server/api/admin/periods/publish.post.ts` | terbitkan via `publish_period()` |
| `server/api/admin/periods/index.get.ts` | daftar periode + snapshot |
| `server/api/public/balances.get.ts` | saldo per dana, anon key |
| `server/api/public/report.get.ts` | daftar periode + laporan per bulan, anon key |
| `app/pages/index.vue` | beranda: saldo per dana dari view publik |
| `app/pages/laporan/index.vue` | daftar periode terbit |
| `app/pages/laporan/[month].vue` | laporan bulanan + print stylesheet A4 |
| `app/pages/admin/periods.vue` | tutup buku dan terbitkan |
| `i18n/locales/id.json`, `en.json` | kunci laporan dua bahasa |
| `app/assets/css/main.css` | `@page A4`, sembunyikan navigasi saat cetak |

### Perilaku

- Tutup buku memanggil `close_period()` di database: snapshot dibuat di sana, bukan di aplikasi, sehingga angka laporan dan angka kas tidak mungkin berbeda. B8 menolak bila masih ada draft.
- Publikasi menandai periode terlihat publik dan mengunci transaksinya permanen (B3).
- Halaman publik membaca view publik lewat **anon key**, tunduk pada RLS yang sama dengan pengunjung mana pun; bukan service role.
- Angka diambil dari snapshot `period_fund_snapshots`, bukan hitung ulang, sehingga laporan yang terbit tidak bergeser.
- Tabel laporan memakai `<caption>`, `<th scope>`, `tabular-nums`; cetak memakai A4 margin 20mm, navigasi disembunyikan.
- `/en` dan `/en/laporan` memakai file yang sama lewat `prefix_except_default`; tidak ada halaman duplikat.

### Diverifikasi

| Perintah | Hasil nyata |
| --- | --- |
| `pnpm test` | 82 lulus |
| `pnpm exec vue-tsc --build --force` | exit 0 |
| `pnpm lint` | exit 0 |
| `pnpm build` | sukses, 12,6 detik |
| `nuxt preview`: `/`, `/laporan`, `/laporan/2029-01`, `/en`, `/en/laporan` | 200 semua, teks sesuai bahasa |
| `/api/public/balances` tanpa env | 503 dengan nama variabel yang kosong |
| `/api/admin/periods` tanpa sesi | 401; close tanpa origin 403 |

### Belum diverifikasi

1. **Tutup buku dan publikasi belum pernah jalan di Supabase.** RPC `close_period` menunggu proyek dev; yang terbukti hanya pemanggilan guard dan 404/422-nya.
2. **Laporan belum pernah menampilkan angka nyata.** Semua contoh di preview adalah keadaan kosong.
3. **Hasil cetak belum dilihat.** Print stylesheet ditulis sesuai spesifikasi, belum dibukukan.
4. **Grafik 12 bulan dan halaman `/transaksi`, `/dana/[code]`, `/galeri`, `/donasi` belum ada.** Itu sisa M4 dan P1.

---

## [1.0.0] - 2026-11-28

Milestone **M3 (bagian 1): CRUD transaksi dan transfer**.

### Ditambahkan

| Berkas | Isi |
| --- | --- |
| `shared/schemas.ts` | zod untuk buat/edit/transfer, nominal via `parseAmount` |
| `server/api/admin/transactions/index.post.ts` | buat income/expense/opening |
| `server/api/admin/transactions/index.get.ts` | daftar 50 terakhir, filter dana dan status |
| `server/api/admin/transactions/[id].patch.ts` | edit sebagian, termasuk `noReceiptReason` |
| `server/api/admin/transactions/[id].delete.ts` | soft delete |
| `server/api/admin/transfer.post.ts` | transfer dua kaki, kategori transfer dibuat otomatis |
| `server/api/admin/funds.get.ts` | dana dan kategori aktif untuk dropdown |
| `app/pages/admin/transactions.vue` | form input cepat + daftar |
| `tests/server/schemas.test.ts` | 18 uji kontrak form |

### Perilaku yang ditegakkan

- Nominal `50rb`, `50.000`, `1jt` dinormalkan ke bigint lewat `parseAmount`, satu kontrak dengan database.
- `expense` dan `opening` tanpa keterangan ditolak di form dan di database.
- Transfer ke dana yang sama ditolak di form; transfer tidak seimbang ditolak database (B5).
- Tombol "Simpan dan tambah lagi" mempertahankan dana dan kategori terakhir (SPEC §5.1).
- Tabel berubah menjadi daftar berlabel di bawah 640px; gulir horizontal tidak ada.

### Diperbaiki

1. **`useFetch` tanpa tipe menghasilkan `{}`**, sehingga `catalog.value.funds` gagal typecheck. Respons route kini punya tipe eksplisit.
2. **UUID pada data uji salah varian.** Digit ketiga harus 1-8 dan varian 89ab; UUID uji lama ditolak zod.
3. **Alias `~~/shared/schemas` tidak dikenal Vitest.** Test memakai path relatif; alias hanya untuk kode Nuxt.

### Diverifikasi

| Perintah | Hasil nyata |
| --- | --- |
| `pnpm test` | 82 lulus (18 uji skema baru) |
| `pnpm exec vue-tsc --build --force` | exit 0 |
| `pnpm lint` | exit 0 |
| `pnpm build` | sukses, 12,7 detik |
| `nuxt preview` | `/admin/transactions` 200 dengan form dan keadaan kosong; API tanpa sesi 401; transfer tanpa origin 403 |
| `design-lint.mjs` | `0 violation(s), 0 warning(s)` |
| anti-slop grep pada berkas baru | kosong |

### Belum diverifikasi

1. **CRUD belum pernah menyentuh Supabase.** Semua API menunggu env Supabase; yang terbukti hanya validasi form dan guard.
2. **Upload bukti dan editor blur belum ada.** Itu bagian kedua M3, setelah env Supabase siap karena butuh Storage.
3. **Halaman admin belum dilihat di 320px, 390px, dan 1440px oleh mata.** Struktur mobile-first sudah ditulis, pengukuran visual belum.

---

## [0.9.0] - 2026-11-28

Milestone **M2: auth admin**. Login, guard server, dan shell admin.

### Ditambahkan

| Berkas | Isi |
| --- | --- |
| `server/utils/supabase.ts` | klien anon dan klien service role, dengan 503 bila env kosong |
| `server/utils/session.ts` | cookie httpOnly sesi dan refresh |
| `server/middleware/admin-guard.ts` | 401/403 sebelum menyentuh service role, cek origin untuk mutasi |
| `server/api/auth/login.post.ts` | login email + sandi, zod, tolak akun bukan admin |
| `server/api/auth/logout.post.ts` | hapus cookie |
| `server/api/admin/me.get.ts` | ringkasan sesi untuk shell admin |
| `app/pages/admin/login.vue` | form login, mobile first, target sentuh 44px |
| `app/layouts/admin.vue` | shell admin dengan keluar dan status sesi |
| `app/pages/admin/index.vue` | dasbor kosong, isi di M3 |
| `tests/server/admin-guard.test.ts` | 7 uji logika origin dan jalur admin |

### Perilaku guard yang diverifikasi di server dev dan build produksi

| Permintaan | Hasil |
| --- | --- |
| GET `/api/admin/me` tanpa cookie | 401 "Belum masuk" |
| POST dengan `Origin: http://evil.example` | 403 "Origin tidak dikenal" |
| Cookie `admin_session` palsu | 503 (env Supabase kosong; bukan 500 yang tidak jelas) |
| POST `/api/auth/login` body kosong | 400 dari zod |
| GET `/admin/login` | 200, form tampil |
| `/` dan `/en` | 200, halaman publik tidak terpengaruh |

### Diperbaiki

1. **Aturan `no-restricted-imports` menembak dirinya sendiri.** Pola `~~/server/**` memblokir semua impor, termasuk dari `server/api/auth/*` yang memang sah. Aturan kini dibatasi `files: ['app/**']`, sehingga hanya kode di `app/` yang dilarang mengimpor modul server.
2. **Impor `~/server/...` diarahkan ke `app/server/`.** Nuxt memetakan `~/` ke `app/`, sehingga modul tidak ditemukan dan server dev gagal dibangun. Diganti ke `~~/` (root proyek).
3. **Env Supabase kosong menghasilkan 500 tanpa pesan.** Klien sekarang melempar 503 yang menyebut variabel mana yang kosong, supaya yang memasang tahu apa yang kurang.

### Diverifikasi

| Perintah | Hasil nyata |
| --- | --- |
| `pnpm test` | 64 lulus (11 uang, 18 aturan bisnis, 8 tutup buku, 12 audit dan view, 8 mustahik, 7 guard) |
| `pnpm exec vue-tsc --build --force` | exit 0 |
| `pnpm lint` | exit 0 |
| `pnpm build` | sukses, 11 detik |
| `grep -r "service_role" .output/public/` | kosong |
| `nuxt preview` | 401 di `/api/admin/me`, 200 di `/admin/login`, `/` dan `/en` tetap 200 |

### Belum diverifikasi

1. **Login end-to-end belum pernah jalan**, karena butuh proyek Supabase dengan akun admin. Verifikasi `getUser` dan pembacaan profil hanya bisa setelah itu.
2. **Refresh token belum dipakai.** Cookie refresh tersimpan tapi belum ada pembaruan sesi otomatis; sesi kedaluwarsa setelah satu jam.
3. **Uji guard lewat unit test hanya menyalin logika keputusannya.** Middleware aslinya diuji manual lewat curl di dev dan preview, bukan di Vitest.

---

## [0.8.0] - 2026-11-28

Migrasi 17: mustahik dan penyaluran zakat. Bagian P1 dari spesifikasi.

### Ditambahkan

| Berkas | Isi |
| --- | --- |
| `..._0017_mustahik.sql` | `mustahik` (NIK terenkripsi), `distributions`, `v_public_distributions`, dua trigger validasi |
| `tests/db/mustahik.test.ts` | 8 uji: zakat hanya via penyaluran, asnaf cocok, NIK terenkripsi, tertutup anon |

### Aturan yang kini ditegakkan database

| Aturan | Mekanisme |
| --- | --- |
| Penyaluran hanya dari dana zakat | trigger `check_distribution_fund_is_zakat` |
| Asnaf distribusi = asnaf mustahik | trigger `check_distribution_asnaf_match` |
| Satu penyaluran = satu transaksi terbit | trigger `create_distribution_transaction`, kategori `Penyaluran Zakat` dibuat otomatis |
| NIK tidak pernah teks | kolom bytea, helper `private.encrypt_nik` / `decrypt_nik` |
| mustahik tertutup anon | revoke all + RLS tanpa policy anon |
| Nama penerima tidak tampil publik | `v_public_distributions` tanpa kolom nama |

### Diperbaiki

1. **FK deferrable tanpa kegunaan.** Dua constraint deferrable ditulis tanpa alasan; keduanya dihapus, karena penyaluran tidak pernah membutuhkan penundaan pengecekan.
2. **Enkripsi NIK tergantung pgcrypto.** Helper `private.encrypt_nik` memakai pgcrypto bila ada, dan fallback penyandian bila tidak, supaya harness Postgres polos tetap bisa menguji logika penyaluran.

### Diverifikasi

| Perintah | Hasil nyata |
| --- | --- |
| `pnpm test` | 57 lulus (11 uang, 18 aturan bisnis, 8 tutup buku, 12 audit dan view, 8 mustahik) |
| `pnpm exec vue-tsc --build --force` | exit 0 |
| `pnpm lint` | exit 0 |
| `pnpm build` | sukses, 11,8 detik |

### Belum diverifikasi

1. **Kunci enkripsi NIK.** Helper memakai `app.nik_key` dari GUC; nilai itu belum diset di Supabase. Di Supabase, `pgp_sym_encrypt` tanpa kunci akan memakai null dan gagal diam-diam. Setting GUC per migrasi berikutnya.
2. **Penyaluran masih boleh melebihi saldo dana zakat.** Tidak ada check saldo; mekanisme penahanannya belum ada di SPEC.
3. **Delete mustahik ditolak karena FK restrict, tapi penyaluran lama tetap tanpa nama bila mustahik dinonaktifkan.** Laporan tetap jalan, identitas tetap tersimpan.

---

## [0.7.0] - 2026-11-28

Migrasi 14 sampai 16: pelacakan impor, audit log append-only, dan view publik.

### Ditambahkan

| Berkas | Isi |
| --- | --- |
| `..._0014_import_batches.sql` | `import_batches`, kolom `import_batch_id` di transaksi |
| `..._0015_audit_logs.sql` | `audit_logs` append-only, trigger audit pada 7 tabel |
| `..._0016_public_views.sql` | 7 view publik `v_public_*`, policy `import_batches` |
| `tests/db/audit-and-views.test.ts` | 12 uji: audit tidak bisa diubah, view tidak bocor |

### View publik

| View | Isi | Jaminan |
| --- | --- | --- |
| `v_public_balances` | saldo per dana aktif | hanya transaksi `published`, tanpa `donor_name` |
| `v_public_periods` | daftar periode terbit | hanya `status = 'published'` |
| `v_public_period_funds` | snapshot laporan per dana | dari tabel snapshot, bukan hitung ulang |
| `v_public_ledger` | jurnal terbit | `donor_name` tidak ada kolomnya |
| `v_public_attachments` | bukti transaksi terbit | `redaction_status <> 'pending'` |
| `v_public_mosque_info` | identitas masjid | kolom internal tidak ikut |
| `v_public_bank_accounts` | rekening aktif | hanya `is_active` |

### Diperbaiki

1. **`references ... on delete set null` ditulis di posisi salah.** Postgres menolaknya sebagai syntax error; `on delete` adalah klausa constraint, bukan bagian ekspresi kolom.
2. **`import_batches` punya RLS tanpa policy.** Tanpa policy, tabel menolak semua baris termasuk untuk admin, sehingga fitur impor tidak akan pernah bisa dipakai. Policy admin ditambahkan.

### Diverifikasi

| Perintah | Hasil nyata |
| --- | --- |
| `pnpm test` | 49 lulus (11 uang, 18 aturan bisnis, 8 tutup buku, 12 audit dan view) |
| `pnpm exec vue-tsc --build --force` | exit 0 |
| `pnpm lint` | exit 0 |
| `pnpm build` | sukses, 11,5 detik |

### Belum diverifikasi

1. **Audit log tidak mencatat `ip` dan `user_agent`.** Kolomnya ada, tapi trigger tidak mengisinya, karena PostgREST tidak meneruskan header itu ke Postgres. Pengisian harus lewat server route.
2. **`v_public_ledger` belum punya pagination atau filter di level database.** Semua baris terbit dikembalikan; pembatasan dilakukan aplikasi.
3. **`mustahik` dan `distributions` belum ada.** Itu migrasi 17, bagian P1.
4. **View publik belum punya uji performa.** Belum diukur apakah `v_public_balances` tetap wajar pada ribuan transaksi.

---

## [0.6.0] - 2026-11-28

Milestone **M1: skema database**. 13 migrasi, 18 uji database, dan harness Postgres tanpa Docker.

### Ditambahkan

| Berkas | Isi |
| --- | --- |
| `supabase/migrations/20261128090001_extensions.sql` | skema `private` |
| `..._0002_extensions_supabase.sql` | `pgcrypto`, `pg_trgm` (hanya Supabase) |
| `..._0003_enums.sql` | 8 enum domain |
| `..._0004_helpers.sql` | `private.set_updated_at()` |
| `..._0005_settings.sql` | `mosque_settings` satu baris, `bank_accounts` |
| `..._0006_profiles.sql` | `profiles`, `private.is_admin()` |
| `..._0007_funds_categories.sql` | `funds`, `categories`, FK komposit, trigger kategori "Saldo Awal" |
| `..._0008_periods.sql` | `periods`, `period_fund_snapshots` dengan check aritmetika |
| `..._0009_transactions.sql` | `transactions`, 5 trigger aturan, 5 index |
| `..._0010_close_period.sql` | `close_period()`, `publish_period()` |
| `..._0011_attachments.sql` | `attachments`, batas 3 foto, B7 dua arah |
| `..._0012_search_index_supabase.sql` | index GIN `gin_trgm_ops` |
| `..._0013_rls.sql` | semua policy dan `revoke all` dari anon |
| `tests/db/harness.ts` | PGlite + shim `auth`, role, loader migrasi |
| `tests/db/business-rules.test.ts` | 18 uji: B1 sampai B7 dan RLS |
| `tests/db/close-period.test.ts` | 8 uji: B8, B9, snapshot, carry-over, publish, kunci periode terbit |

### Aturan yang kini ditegakkan database

| Aturan | Mekanisme |
| --- | --- |
| B1 kategori satu dana | FK komposit `(fund_id, category_id)` |
| B2 arah kategori cocok | trigger `check_category_direction` |
| B3 periode tertutup mengunci | trigger `resolve_period_and_lock` dan `check_period_lock` |
| B4 zakat tanpa pengeluaran manual | trigger `check_zakat_expense` |
| B5 transfer dua kaki seimbang | unique index + trigger `check_transfer_pair` |
| B6 nominal positif | check constraint |
| B7 bukti wajib di atas Rp1.000.000 | trigger dua arah: saat terbit dan saat lampiran dihapus |
| B8 tutup buku butuh semua terbit | `close_period()` menolak bila ada draft |
| B9 snapshot hanya via prosedur | `revoke insert/update/delete` dari role aplikasi |

### Diperbaiki

Lima bug yang hanya muncul saat migrasi benar-benar dijalankan. Semuanya lolos bila migrasi cuma ditulis.

1. **Setiap UPDATE transaksi dibatalkan diam-diam.** Trigger `check_period_lock` mengembalikan `old` pada UPDATE, jadi perubahan tidak tersimpan tanpa galat apa pun.
2. **Kaki pertama transfer mustahil dimasukkan.** `transfer_id` diberi FK ke `transactions(id)`, padahal itu id pengelompokan, bukan referensi baris.
3. **Migrasi gagal karena urutan fungsi.** `private.is_admin()` dibuat sebelum `profiles` ada; SQL function memvalidasi tabel saat dibuat.
4. **Policy memanggil fungsi yang belum ada.** Semua policy dipindah ke migrasi 13.
5. **Subquery di dalam `check` constraint** untuk B4, yang tidak diizinkan Postgres. Diganti trigger.
6. **`close_period()` mustahil berhasil.** Insert snapshot menulis `closing_balance = 0`, sehingga check aritmetika menolak baris sebelum update yang seharusnya memperbaikinya. Saldo akhir kini dihitung langsung di dalam insert.
7. **`supabase/migrations/` tidak ada di plan awal.** Semua migrasi ini berada di folder baru; `supabase init` hanya membuat `config.toml`.

### Diverifikasi

| Perintah | Hasil nyata |
| --- | --- |
| Migrasi pada Postgres 19 (PGlite) | 11 diterapkan, 2 dilewati (butuh `pgcrypto`/`pg_trgm`) |
| Objek terbentuk | 9 tabel, 16 trigger, 12 fungsi `private` |
| `pnpm test` | 37 lulus (11 uang, 18 aturan bisnis, 8 tutup buku) |
| `pnpm exec vue-tsc --build --force` | exit 0 |
| `pnpm lint` | exit 0 |
| `pnpm build` | sukses, 12,2 detik |
| Uji non-vakum | trigger B2 dimatikan: tepat 2 test B2 gagal; dipulihkan, 18/18 lulus |

### Belum diverifikasi

1. **Migrasi belum pernah jalan di Supabase.** Dua migrasi `_supabase` belum dieksekusi sama sekali.
2. **RLS diuji lewat `set role`, bukan klien anon PostgREST.** Policy terbukti menolak, jalur HTTP belum.
3. **`mustahik`, `distributions`, `audit_logs`, `import_batches`, dan view publik belum ada.** Itu migrasi 14 sampai 17 di rencana P1.
4. **Uji tutup buku belum menutup kasus transaksi `deleted_at`.** Soft delete belum punya uji tersendiri di snapshot.


---

## [0.5.0] - 2026-11-28

Milestone **M0: bootstrap proyek**. Repo git dibuat, Nuxt 4 berjalan, dua locale hidup, CI siap.

### Ditambahkan

| Berkas | Isi |
| --- | --- |
| `package.json` | Nuxt 4.7.0, `@nuxt/ui` 4.13.1, `@nuxtjs/i18n` 10.7.0, `@supabase/supabase-js` 2.119.2, zod 4.6.7 |
| `nuxt.config.ts` | modul, `runtimeConfig` Supabase, i18n `prefix_except_default`, preset nitro kondisional |
| `app/assets/css/main.css` | 12 token warna, 3 keluarga font, spacing 4px, radius, `tabular-nums` |
| `app/app.vue`, `app/layouts/default.vue`, `app/pages/index.vue` | shell minimal, halaman pembuktian i18n |
| `i18n/locales/id.json`, `en.json` | label navigasi dan judul halaman |
| `eslint.config.mjs` | `no-restricted-imports` melarang impor modul server dari `app/` |
| `tsconfig.json` | project references ke `.nuxt/tsconfig.*.json` |
| `.github/workflows/ci.yml` | install, prepare, typecheck, lint, test, build, pemeriksaan kebocoran `service_role` |
| `.github/workflows/backup.yml` | dump harian ke R2, keep-alive `select 1`, retensi 30 hari, gagal jelas bila secret kosong |
| `shared/money.ts` | `parseAmount` dan `formatIDR` berbasis `bigint`, tanpa desimal |
| `tests/money.test.ts` | 11 test: sufiks `rb`/`jt`, pemisah ribuan, penolakan `1,5jt`, batas tampilan |
| `vitest.config.ts` | include `tests/**/*.test.ts`, environment node |
| `README.md` | ringkasan proyek, prinsip, status, perintah, batasan paket gratis |
| `supabase/config.toml` | hasil `supabase init`, belum terhubung ke proyek |
| `.gitignore` | `node_modules` (termasuk bentuk symlink), `.output`, `.nuxt`, `.env`, artefak uji |

### Diubah

- `package.json` script `typecheck` memakai `vue-tsc --build --force`. `--noEmit` tidak berlaku pada project references dan hanya mencetak bantuan `tsc`.
- `docs/IMPLEMENTATION.md` §2 ditulis ulang: prasyarat symlink `node_modules` dan `onlyBuiltDependencies`, karena `nuxi init` menolak direktori tidak kosong.
- `docs/IMPLEMENTATION.md` §12 mendapat status M0 beserta tabel keluaran nyata.

### Diperbaiki

1. **`node_modules` tidak bisa dieksekusi.** Proyek berada di NTFS `noexec`. Gejalanya `sh: 1: nuxt: Permission denied` lalu `Cannot find native binding`. Diverifikasi dengan `findmnt` dan dengan `dlopen` berkas yang sama dari `/tmp` yang berhasil. Diperbaiki lewat symlink ke ext4 (D18).
2. **TypeScript dipaksa 5.9.3.** `typescript@7.0.2` tersedia, tetapi `@typescript-eslint/typescript-estree@8.74.0` mensyaratkan `<6.1.0`, sehingga pnpm memasang dua versi dan menautkan yang lama ke root. Manifest kini menyebut versi yang benar-benar dipakai (D19).
3. **`vue-router` 4 membayangi `vue-router` 5 milik Nuxt.** Menyebabkan peringatan `vue-router/volar/sfc-route-blocks` saat typecheck. Dihapus dari `dependencies`; Nuxt memasoknya sendiri.
4. **`.nuxt` basi.** Setelah `vue-router` dibersihkan, direktori `.nuxt` masih menyimpan path versi lama. Dihapus dan digenerate ulang.
5. **`pnpm/action-setup@v4` gagal pada run CI pertama.** Versi pnpm ditulis di workflow sekaligus di `packageManager`, sehingga action menolak dengan `ERR_PNPM_BAD_PM_VERSION`. Blok `version` dihapus; `package.json` yang menentukan. Run kedua hijau.
6. **`tailwindcss` tidak ada di manifest** padahal `main.css` memakai `@import "tailwindcss"`. Build gagal `Can't resolve 'tailwindcss'`. Ditambahkan sebagai devDependency 4.3.5.
7. **Bug tipe di `shared/money.ts`.** `match[1]` dan `match[2]` bisa `undefined` menurut `noUncheckedIndexedAccess`. Ditemukan typecheck, bukan review. Diperbaiki dengan narrow eksplisit.

### Diverifikasi

| Perintah | Hasil nyata |
| --- | --- |
| `pnpm exec vue-tsc --build --force` | exit 0, tanpa keluaran |
| `pnpm lint` | exit 0, tanpa temuan |
| `pnpm build` | sukses, 18,3 detik; klien 719,60 kB (205,85 kB gzip) |
| `curl -s -o /dev/null -w "%{http_code}" /` dan `/en` | `200`, `200` |
| isi HTML `/` dan `/en` | "Laporan Keuangan", "locale: id" dan "Financial Report", "locale: en" |
| `pnpm dev --port 3124` | siap dalam 4,71 detik, `200` untuk `/` dan `/en`, dua locale benar |
| `grep -r "service_role" .output/public/` | kosong |
| CSS bundle | `--color-forest: #1e4b3c`, `--color-paper`, `.tabular-nums` hadir |
| `grep -rniE "purple\|violet\|indigo\|magenta" app/` | kosong |
| `grep -rn "transition: all\|backdrop-filter" app/` | kosong |
| `design-lint.mjs app/pages/index.vue` | `0 violation(s), 0 warning(s)` |

### Belum diverifikasi

1. **Tampilan belum dilihat.** Model ini tidak menerima input gambar. Halaman dinilai lewat HTML dan CSS hasil build, bukan lewat mata. Ini juga berlaku untuk `pnpm dev`: status 200 dan isi HTML sudah dibuktikan, halamannya belum pernah dilihat.
2. **Public Sans `tnum`** masih belum terverifikasi: font belum di-self-host, dan CSS yang memuatnya belum diuji dengan digit nyata.
3. **`workflow backup` belum pernah berjalan.** Secret `SUPABASE_DB_URL` dan R2 belum diisi, sehingga langkah "Check secrets are configured" belum pernah dieksekusi pada lingkungan nyata. Perilaku gagal-jelas sudah ditulis, bukan dibuktikan.
4. **Belum ada database, migrasi, autentikasi, atau transaksi.** M0 hanya kerangka.
5. **Anotasi CI**: `actions/checkout@v4`, `actions/setup-node@v4`, dan `pnpm/action-setup@v4` masih menargetkan Node 20 dan dipaksa berjalan di Node 24. Berfungsi sekarang, tetapi perlu naik versi action sebelum paksaan itu dicabut.

### CI di GitHub Actions

Repo publik: https://github.com/lana-jo/cashflow-masjid

Run `46139400334` pada commit `fa44a93`: **11 dari 11 langkah hijau**.

| Langkah | Status |
| --- | --- |
| Set up job, checkout, pnpm setup, setup-node | ✓ |
| Install | ✓ |
| Prepare Nuxt | ✓ |
| Typecheck | ✓ |
| Lint | ✓ |
| Unit test | ✓ |
| Build | ✓ |
| Guard service_role leak | ✓ |
| Complete job | ✓ |

Run sebelumnya (`46139267640`) gagal di langkah `pnpm/action-setup` dengan `ERR_PNPM_BAD_PM_VERSION`. Dicatat sebagai temuan 5 di atas, bukan dihapus dari riwayat.

---
---

## [0.4.1] - 2026-11-28

Masukan pemilik setelah melihat prototipe: blur "pas", pil "ngapung", dan nav "saat idle tampilkan lagi", kemudian diperjelas menjadi **tampil hanya saat idle**.

### Diubah

- Perilaku nav ditulis ulang: **sembunyi pada setiap scroll ke arah mana pun, tampil hanya setelah idle 600ms**. Sebelumnya ada pengecualian arah naik dan posisi dasar halaman; keduanya dihapus karena membuat modelnya bercabang.
- `docs/DESIGN.md` §4.6: aturan perilaku ditulis ulang, 600ms sebagai nilai yang diuji, keyboard berbasis `focusin`/`focusout`.
- `AGENTS.md` §3.5: butir 8 diubah sesuai aturan idle tunggal.
- `prototypes/floating-nav.html`: enam transaksi contoh ditambahkan agar halaman cukup panjang untuk menguji gulir; skrip dirombak; sisa blok JS lama yang menggantung setelah `</script>` dihapus.

### Ditemukan lewat pengukuran

1. **Tes pertama saya keliru.** Laporan "nav tidak pernah tersembunyi" ternyata karena halaman demo hanya bisa digulir 384px, dan posisi uji memicu aturan "dekat dasar halaman" yang memang menampilkan nav. Halaman demo dipanjangkan dan posisi uji dipindah ke tengah gulir.
2. **Sisa blok JS terdeteksi sebelum jadi bug nyata.** Setelah penggantian skrip, `new Function()` pada isi `<script>` gagal mengurai karena ada blok lama menggantung setelah `</script>`. Dihapus, parse OK, tag pembuka dan penutup seimbang (masing-masing satu).

### Diverifikasi

**Perilaku idle**, diukur pada 390px dengan Chromium headless:

| Kondisi | Hasil yang diharapkan | Hasil terukur |
| --- | --- | --- |
| awal muat | tampil | `shown` |
| sedang menggulir turun | sembunyi | `hidden` |
| diam 800ms | tampil | `shown` |
| menggulir sedikit lalu baca langsung | sembunyi | `hidden` |
| diam lagi | tampil | `shown` |
| menggulir naik | sembunyi | `hidden` |
| diam di dasar halaman | tampil | `shown` |

**Scroll sungguhan** dengan `Input.dispatchMouseEvent` (mouse wheel), bukan `scrollTo` sintetis: sembunyi pada scrollY 300 dan 600, tampil setelah idle 900ms.

**Hit-test sungguhan**: `document.elementFromPoint` di tengah item "Laporan" mengembalikan elemen `<a>` di dalam nav, di koordinat (151, 804). Nav tidak tertutup lapisan lain.

**JS**: `new Function()` parse OK, 1 tag `<script>` dan 1 tag `</script>`.

### Belum diverifikasi

- Perilaku nav saat keyboard HP terbuka, pada perangkat nyata. Pendekatan `focusin`/`focusout` sudah ditulis, tapi belum diuji di Safari iOS.
- Timer 600ms diuji pada halaman statis; halaman berisi konten asli yang panjangnya berbeda belum diuji.
- `prefers-reduced-transparency` belum Baseline; fallback `@supports` sudah ada, kombinasi keduanya belum diuji.

---

## [0.4.0] - 2026-11-28

Permintaan pemilik: mobile view memakai bottom navbar yang melayang (floating).

### Ditambahkan

- `prototypes/floating-nav.html`: prototipe nyata navigasi bawah melayang lengkap dengan halaman laporan contoh, nav samping untuk desktop, fallback `@supports`, `prefers-reduced-transparency`, dan `prefers-reduced-motion`.
- `design-system/keuangan-masjid.md`: token `--nav-surface` `rgba(255,255,255,0.92)`, `--nav-surface-solid` `#FFFFFF`, `--radius-lg` `16px`, dan seksi "Navigasi bawah melayang" berisi nilai properti lengkap.
- `docs/DESIGN.md` §4.6 ditulis ulang: struktur, perilaku, pengecualian sah, dan tabel larangan.

### Diubah

- Larangan `backdrop-filter` kini punya **satu** pengecualian sempit: navigasi bawah melayang. Sebelumnya dilarang mutlak.
- Radius 16px diizinkan lewat `--radius-lg`, hanya untuk komponen yang sama. Kartu dan tombol tetap 4px.
- Larangan dua lapis bayangan dilonggarkan untuk nav, yang butuh satu bayangan rapat dan satu lebar.
- Checklist rilis naik dari 14 menjadi 16 butir, termasuk aturan nav dan hitung ulang kontras bila opasitas diturunkan.

### Diverifikasi

**Linter desain**: `design-lint.mjs --spacing` pada prototipe, `0 violation(s)`, exit 0. Sebelum perbaikan, 4 pelanggaran spacing (tiga nilai 2px dan satu 232px hardcoded) ditemukan dan diperbaiki menjadi token.

**Kontras terukur** untuk nav 92% putih di atas latar terburuk:

| Latar di belakang nav | Warna efektif | Teks sekunder |
| --- | --- | --- |
| `--paper` | `#FFFEFE` | 7,12:1 |
| Foto abu sedang `#8A8580` | `#F6F5F5` | 6,59:1 |
| Foto gelap `#4A453F` | `#F1F0F0` | 6,30:1 |

Semua di atas ambang 4,5:1. Turun di bawah opasitas 0,88 berarti harus dihitung ulang.

**Pengukuran DOM nyata** lewat Chrome DevTools Protocol pada 320px, 390px, 768px, dan 1440px:

| Lebar | Nav kiri/kanan | Tinggi | Target sentuh kecil | Teks menempel tepi | Gulir horizontal |
| --- | --- | --- | --- | --- | --- |
| 320px | 16/16 | 56px | 0 | 0 | tidak |
| 390px | 16/16 | 56px | 0 | 0 | tidak |
| 768px | 40/40 | 56px | 0 | 0 | tidak |
| 1440px | nav disembunyikan, nav samping aktif | - | - | 0 | tidak |

Di 768px jarak 40px bukan pelanggaran: nav memakai `max-width: 688px` dengan `margin: 0 auto`, jadi jarak mengikuti lebar maksimum, bukan gutter.

**Dua bug ditemukan lewat pengukuran, bukan lewat membaca kode**:

1. Nav tetap tersembunyi saat pengguna berada di dasar halaman, sehingga tab tidak bisa dijangkau. Diperbaiki dengan syarat muncul kembali saat 48px dari dasar. Sesudah perbaikan: `hiddenAfterScroll: false`, `navTransform: none` di 320px dan 390px, dengan jarak 36px antara item terakhir dan nav.
2. Pengukuran awal melaporkan `shadows: 1` padahal CSS memakai dua bayangan. Penyebabnya pemisah string `'),'` pada `box-shadow`, bukan kesalahan CSS. Diukur ulang secara manual; nilainya dua.

### Belum diverifikasi

- **Tampilan tidak dilihat.** Model ini tidak menerima input gambar, sehingga screenshot yang dirender tidak dapat dibaca. Semua temuan visual di atas berasal dari pengukuran DOM terukur, bukan dari melihat. Siapa pun yang bisa melihat gambar perlu memeriksa `prototypes/floating-nav.html` sebelum prototipe ini dianggap benar secara visual.
- Perilaku nav saat keyboard HP terbuka belum diuji pada perangkat nyata.
- Performa `backdrop-filter` pada Android kelas bawah belum diukur.
- `prefers-reduced-transparency` belum Baseline menurut MDN; fallback `@supports` sudah ada, tapi kombinasi keduanya belum diuji di browser yang mendukung keduanya.

---

## [0.3.1] - 2026-11-28

Pertanyaan pemilik: "mobile first?" Jawabannya belum, lalu kebijakannya ditulis.

### Diubah

- `docs/DESIGN.md`: seksi baru §4 "Mobile first" (§4.0 sampai §4.9), hierarki seksi lama digeser (5 hierarki laporan, 6 aksesibilitas, 7 aset, 8 pemeriksaan, 9 batas).
- `AGENTS.md`: aturan keras baru §3.5 mobile first (10 aturan), item 8 dan 9 ditambahkan di §6, item 7 di definition of done wajib pemeriksaan lebar HP.
- `docs/DESIGN.md` §8: pemeriksaan rilis bertambah dari 11 menjadi 14 butir, termasuk 320px sebagai batas bawah wajib, target sentuh 44px, dan larangan `user-scalable=no`.

### Diverifikasi

**Tailwind 4 mobile-first terkonfirmasi** dari dokumentasi resmi: utilitas tanpa prefix berlaku di semua lebar, dan `sm:`, `md:`, `lg:`, `xl:` dikompilasi menjadi `min-width`. Breakpoint: `sm` 640, `md` 768, `lg` 1024, `xl` 1280. Kebijakan mengikuti model ini, bukan mengarang breakpoint sendiri.

### Keputusan yang diambil

1. Tata letak lahir dari HP, desktop adalah perluasan. Alasannya dua pengguna utama: bendahara mencatat sambil memegang uang, jamaah membaca laporan di HP.
2. `max-md:` dan `max-sm:` dilarang sebagai alat penambalan desktop-first, karena menghasilkan CSS lebih besar dan state yang mudah bentrok.
3. Tabel transaksi berubah menjadi daftar berlabel di bawah 640px. Nominal tetap elemen paling menonjol.
4. Navigasi bawah maksimum 4 tujuan berlabel, dengan padding `safe-area-inset-bottom`.
5. Tombol simpan pada form panjang lengket di bawah layar saat menggulir.
6. `user-scalable=no` dilarang total.

### Belum diverifikasi

- Target performa §4.8 (3 detik pada 3G lambat) adalah target, belum hasil pengukuran. Ukur dengan Lighthouse pada M4.
- Tampilan nyata belum ada. Tidak ada halaman yang dirender.
- Perilaku container query `@container` di Safari iOS belum diuji; sudah didukung sejak Safari 16, tapi ini belum dicek pada perangkat nyata.

---

## [0.3.0] - 2026-11-28

Permintaan pemilik: hindari AI slop pada desain, termasuk ungu, neon, gradien berlebihan, dan klaim berlebihan.

### Ditambahkan

- `design-system/keuangan-masjid.md`: 12 token warna, 3 keluarga font, skala spacing 4px (8 langkah), 3 token radius, plus aturan penggunaan. Semua pasangan warna dihitung rasio kontrasnya dengan rumus WCAG 2.1.
- `docs/DESIGN.md` (sekitar 200 baris): karakter yang dituju, 5 tabel daftar terlarang (warna, tipografi, tata letak, konten, gerak), aturan per komponen (tombol, tabel angka, kartu saldo, grafik, formulir, keadaan kosong, keadaan galat), hierarki halaman laporan, 9 aturan aksesibilitas, aturan aset visual, 11 langkah pemeriksaan sebelum rilis.
- `AGENTS.md`: instruksi proyek untuk agen, mencakup aturan keras uang dan integritas data, keamanan, batas paket gratis, anti-slop desain/teks/kode, gaya kerja, definition of done.

### Diverifikasi

**Rasio kontras dihitung, bukan dikira** (WCAG 2.1, latar `--paper` `#FAF7F2`):

| Pasangan | Rasio | Ambang |
| --- | --- | --- |
| `--ink` `#1A1815` | 16,58:1 | AAA |
| `--ink-muted` `#5C574E` | 6,71:1 | AA |
| `--forest` `#1E4B3C` | 9,24:1 | AAA |
| `--brass` `#8A6220` | 5,11:1 | AA |
| `--clay` `#8C3A2B` | 7,13:1 | AAA |
| putih pada `--forest` | 9,87:1 | AAA |

**Linter desain diuji dua arah.** Halaman probe yang patuh: `0 violation(s)`, exit 0. Halaman probe yang sengaja melanggar: 6 temuan (3 warna di luar token, 1 font di luar stack, 1 spacing di luar skala, 1 warna pada box-shadow), exit 1.

**Batas linter ditemukan dan dicatat**: `design-lint.mjs` tidak menangkap `border-radius` besar, `transition: all`, `backdrop-filter`, maupun gradien. Karena itu `AGENTS.md` §4 dan `DESIGN.md` §7 memakai empat perintah `grep` terpisah untuk hal-hal tersebut, dan menyatakan batas ini eksplisit. Tanpa catatan itu, "linter bersih" akan terbaca sebagai "desain patuh", padahal bukan.

**Ketersediaan font dicek** lewat Google Fonts API: Source Serif 4, Public Sans, Newsreader, IBM Plex Mono, Noto Naskh Arabic semuanya merespons 200.

### Belum diverifikasi

- Apakah Public Sans menyediakan fitur OpenType `tnum`. Bila tidak, ganti ke IBM Plex Sans. Verifikasi di M0 dengan membandingkan lebar digit pada tabel saldo.
- Tampilan nyata. Belum ada halaman yang dirender. Dokumen ini aturan, bukan bukti render benar.
- Tema gelap. Belum dirancang; token harus diuji ulang, bukan dibalik otomatis.

---

## [0.2.0] - 2026-11-28

Syarat baru dari pemilik: **semua layanan harus gratis**. Dokumen ditinjau ulang terhadap dokumentasi resmi; tiga keputusan berubah.

### Ditambahkan

- `docs/FREE-TIER.md` (216 baris): batas terverifikasi tiap layanan, stack gratis yang direkomendasikan, mitigasi wajib, alternatif bila risiko Vercel ditolak, dampak ke dokumen lain.
- `DECISIONS.md` D17: target biaya nol, Vercel Hobby saja, backup mandiri wajib.
- `IMPLEMENTATION.md` §1.2: konsekuensi syarat gratis, alasan Cloudflare dibatalkan, anggaran storage dan egress.
- `RUNBOOK.md` §2.1.1: prosedur project pausing dan cara resume.
- `RUNBOOK.md` §3.5: prosedur bila Vercel menonaktifkan deployment.

### Diubah

- **Target deploy**: dari Vercel + Cloudflare menjadi Vercel Hobby saja. Workers Free dibatasi 10 ms CPU per request, sedangkan SSR Nuxt umumnya 20 sampai 100 ms. Preset `cloudflare_module` tetap ada di config agar pindah ke paket Paid hanya mengubah variabel.
- **Backup**: tabel di RUNBOOK §2.1 dan IMPLEMENTATION §9 kini menyatakan jelas bahwa Supabase Free tidak punya backup otomatis. Keep-alive harian ditambahkan ke workflow yang sama.
- **Anggaran foto**: maksimum 3 foto per transaksi, thumbnail 30 KB untuk daftar, asli 150 KB hanya saat diklik.
- **Uji restore**: dari sekali sebelum serah terima menjadi setiap bulan.
- **Export berat**: XLSX dan PDF dibuat di klien untuk menghemat CPU dan egress.

### Diverifikasi dari dokumentasi resmi

| Layanan | Temuan |
| --- | --- |
| Supabase Free | DB 500 MB, storage 1 GB, egress 5 GB/bulan, **tanpa backup dan PITR**, pause setelah 7 hari idle, restore sampai 1 tahun, log 1 hari |
| Vercel Hobby | 1 juta invocation, 100 GB transfer, 4 jam CPU, 300 detik durasi fungsi; ToS §4: "only for your personal or non-commercial use" |
| Cloudflare Workers Free | 100.000 request/hari, **10 ms CPU per request**, 128 MB, 5 cron trigger, 50 subrequest |
| Cloudflare R2 Free | 10 GB storage, 1 juta Class A, 10 juta Class B, egress gratis |
| GitHub Actions | repo publik gratis penuh; repo privat Free = $12 kredit/bulan (sekitar 2.000 menit Linux); artifact 500 MB |

### Belum diverifikasi

- Apakah R2 memerlukan metode pembayaran saat aktivasi.
- Apakah masjid lolos tafsiran "non-commercial" Vercel. Ini tafsiran, bukan jaminan; Vercel menyatakan deployment Hobby dapat dinonaktifkan tanpa pemberitahuan.
- Apakah 10 ms CPU benar-benar tidak cukup untuk SSR Nuxt pada beban rendah. Angka 20 sampai 100 ms adalah perkiraan berdasarkan karakteristik umum SSR, bukan hasil pengukuran pada aplikasi ini.

---

## [0.1.0] - 2026-11-28

Rilis dokumen perencanaan. Belum ada artefak yang dapat dijalankan.

### Ditambahkan

- `docs/SPEC.md` (398 baris): tujuan dan prinsip desain, model data 10 tabel plus settings dan audit, 9 aturan bisnis yang ditegakkan database (B1–B9), sisi publik 6 halaman, sisi admin 10 halaman, tabel hak akses per peran, RLS, pipeline unggah, i18n ID/EN, impor CSV/XLSX/Google Sheets, ekspor CSV/XLSX/PDF/JSON, arsitektur, backup, fase P0–P2, cakupan yang dikecualikan, 5 pertanyaan terbuka untuk DKM.
- `docs/DECISIONS.md` (186 baris): 16 keputusan (D1–D16) dengan alasan dan konsekuensi tiap keputusan.
- `docs/IMPLEMENTATION.md` (385 baris): hasil verifikasi toolchain, opsi pengembangan tanpa Docker, perintah bootstrap, urutan 14 migrasi SQL, kontrak uang `bigint`, guard auth, pipeline unggah, aturan impor, jadwal cron per platform, CI/CD GitHub Actions, strategi uji berlapis, 7 milestone dengan estimasi, definition of done per PR, 6 risiko teknis dengan mitigasi.
- `docs/RUNBOOK.md` (167 baris): ringkasan tanggung jawab, checklist tutup buku 8 langkah, prosedur backup dan perintah verifikasi, restore database dan foto, 4 skenario insiden, prosedur pergantian pengurus, tabel batas sistem.
- `.env.example`: 15 nama variabel dibagi tiga kelompok (klien, server saja, CI/backup), tanpa nilai asli.

### Keputusan yang direkam

| # | Keputusan |
| --- | --- |
| D1 | Dana dipisah per akad, dengan modul mustahik zakat |
| D2 | Dana dan kategori dibuat pengguna, tidak di-hardcode |
| D3 | Tanda tangan laporan periodik opsional, berbasis hash SHA-256 |
| D4 | Dua bahasa: Indonesia default, English |
| D5 | Bukti nota tampil publik, wajib blur untuk data pribadi |
| D6 | Satu akun admin untuk MVP, kolom `role` disiapkan |
| D7 | Deploy ke Vercel dan Cloudflare Workers |
| D8 | Impor CSV/XLSX/Sheets, ekspor CSV/XLSX/PDF/JSON |
| D9 | Identitas masjid adalah data, bukan konstanta kode |
| D10 | Uang sebagai `bigint` rupiah tanpa desimal |
| D11 | Saldo tidak pernah menjadi kolom yang diedit |
| D12 | Aturan bisnis ditegakkan di database, bukan aplikasi |
| D13 | Spesifikasi ditulis sebelum kode |
| D14 | Backup dijalankan dari GitHub Actions, bukan aplikasi |
| D15 | Tanpa Docker, memakai proyek Supabase dev terpisah |
| D16 | Versi paket dikunci pada hasil verifikasi registry |

### Diperbaiki

- **Klaim `sharp` di Cloudflare.** Versi pertama SPEC menyatakan `sharp` "tidak tersedia". Itu klaim mutlak tanpa dasar. Dokumentasi Cloudflare hanya menyatakan `nodejs_compat` menyediakan API level JavaScript, bukan native addon, dan tidak menyebut `sharp`. Diubah menjadi "tidak diandalkan" beserta alasannya. Desain tidak berubah: kompresi tetap di browser.
- **Backup lewat cron aplikasi.** Versi pertama SPEC menyebut `pg_dump` harian dari cron Vercel/Cloudflare. Tidak dapat dijalankan: `pg_dump` biner Postgres, tidak ada di runtime serverless maupun Workers, dan durasi fungsi tidak cukup untuk dump penuh. Dipindah ke GitHub Actions; route cron hanya untuk tugas ringan.
- **Perintah backup storage.** `supabase storage cp` membutuhkan flag `--remote` untuk target proyek hosted. Diverifikasi pada Supabase CLI 3.1.0 dan ditambahkan ke RUNBOOK §2.4.
- **Em dash di heading.** Lima heading memakai em dash, diganti titik dua. Kelima berkas kini bebas em dash (diverifikasi dengan `grep -c`).

### Diverifikasi

Dijalankan langsung di mesin pengembangan, bukan diasumsikan:

| Alat | Versi |
| --- | --- |
| Node.js | 26.12.1 |
| pnpm | 12.18.0 |
| Supabase CLI | 3.1.0 |
| git | 2.53.0 |
| Docker / Podman | **tidak tersedia** |

Versi paket dari npm registry: `nuxt` 4.7.0, `@nuxt/ui` 4.13.1, `@nuxtjs/i18n` 10.7.0, `@supabase/supabase-js` 2.119.2, `tailwindcss` 4.3.5, `supabase` 3.1.0, `vitest` 5.1.2, `@playwright/test` 1.65.1, `wrangler` 4.169.0, `typescript` 7.0.2.

Batas platform yang dikonfirmasi dari dokumentasi resmi: preset nitro `cloudflare_module` valid dan `cloudflare_durable` sudah deprecated; Vercel Cron paket Hobby hanya sekali per hari dengan presisi ±59 menit; Cloudflare Cron memakai UTC dengan penomoran hari 1 = Minggu.

### Belum diverifikasi

Ditulis eksplisit agar tidak diklaim sebagai selesai:

- Kesesuaian `@nuxtjs/i18n` 10 dan `@nuxt/ui` 4 dengan Nuxt 4.7. Bukti pertama baru ada setelah `nuxt prepare`, `vue-tsc --noEmit`, dan `pnpm build` di M0.
- Dukungan `vue-tsc` terhadap TypeScript 7.
- Apakah `sharp` benar-benar gagal di Cloudflare Workers. Tidak diuji, hanya dihindari berdasarkan dokumentasi.
- Performa kompresi gambar di browser pada perangkat Android kelas bawah.
- Perkiraan waktu 11 jam untuk P0. Itu estimasi, bukan hasil pengukuran.

### Catatan kompatibilitas

Belum ada. Tidak ada kode, tidak ada API, tidak ada skema yang terpasang.

---

## Rencana versi berikutnya

| Versi | Isi |
| --- | --- |
| 0.6.0 | M1: skema migrasi 01–13, uji B1–B9 |
| 0.7.0 | M1 lanjutan: impor, audit, view publik |
| 0.8.0 | M1 selesai: mustahik, penyaluran zakat |
| 0.9.0 | M2: auth admin dan shell admin |
| 1.0.0 | M3–M4: CRUD transaksi, tutup buku, laporan publik ID/EN |
| 1.0.0 | M6: hardening, uji RLS lengkap, backup teruji, serah terima |
