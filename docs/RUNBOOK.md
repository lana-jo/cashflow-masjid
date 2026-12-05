# Runbook Operasional

Prosedur yang dijalankan manusia saat sistem sudah live. Setiap langkah punya perintah atau tempat yang jelas.
Versi: 0.1 · 2026-11-28

---

## 0. Ringkasan tanggung jawab

| Tugas | Frekuensi | Pelaksana |
| --- | --- | --- |
| Input transaksi harian | setiap hari ada uang masuk/keluar | bendahara |
| Lengkapi lampiran transaksi > 1 juta | sebelum tutup buku | bendahara |
| Tutup buku bulan lalu | tanggal 1–5 bulan berikutnya | bendahara |
| Publish laporan | setelah tutup buku | bendahara (atau ketua bila multi-peran aktif) |
| Ekspor penuh dan simpan di luar sistem | akhir bulan | bendahara |
| Cek status backup | bulanan | pengelola teknis |
| Uji restore | sekali sebelum serah terima, lalu tiap 6 bulan | pengelola teknis |
| Rotasi kunci | saat ada pergantian pengurus atau dugaan kebocoran | pengelola teknis |

---

## 1. Checklist tutup buku bulanan

Jalankan berurutan. Jangan lompat ke publish sebelum poin 4 bersih.

1. **Periksa draft.** Admin → Dasbor → kartu "Transaksi draft". Semua harus `published` atau dihapus.
2. **Periksa lampiran.** Filter transaksi bulan itu dengan `redaction_status = 'pending'`. Setiap lampiran wajib diblur atau ditandai `no_pii` sebelum terbit.
3. **Cocokkan kas fisik.** Bandingkan saldo per dana di aplikasi dengan uang di kotak amal dan rekening bank. Selisih dicatat sebagai transaksi koreksi **sebelum** tutup buku, dengan keterangan yang jelas.
4. **Periksa penyaluran zakat.** Total pengeluaran dana zakat harus sama dengan total `distributions` bulan itu. Kalau berbeda, ada transaksi yang salah dana.
5. **Tutup buku.** Admin → Periode → pilih bulan → "Tutup Buku". Sistem membuat snapshot per dana dan mengunci transaksi.
6. **Pratinjau laporan.** Buka halaman laporan sebagai publik (mode incognito). Periksa angka saldo awal, total masuk, total keluar, saldo akhir.
7. **Publish.** Setelah yakin. Ini terkunci permanen.
8. **Ekspor dan arsipkan.** Admin → Ekspor → CSV + XLSX + JSON. Simpan di dua tempat berbeda (misalnya Google Drive DKM dan flashdisk bendahara).

Bila langkah 3 menemukan selisih yang belum bisa dijelaskan: **jangan tutup buku**. Periode terbuka lebih baik daripada laporan salah.

---

## 2. Backup

### 2.0 Kejadian 2026-11-28 s.d. 2026-12-05: backup gagal 6 hari tanpa disadari

Ini sebabnya bagian ini ditulis ulang, bukan ditambah.

**Apa yang terjadi.** Workflow `backup` terjadwal setiap hari dan **gagal
setiap hari sejak pertama kali dijadwalkan**. Tidak ada satu pun backup
yang pernah berhasil. Tidak ada yang tahu sampai diperiksa manual tujuh
hari kemudian.

**Dua akar masalah.**

1. **Cek secrets ada sebelum keep-alive.** Langkah pertama gagal karena
   `R2_*` kosong, dan langkah `keep-alive` (`select 1`) tidak pernah
   dijalankan. Supabase Free mem-pause project setelah **7 hari tanpa
   aktivitas database**. Kita berada satu hari dari project ter-pause, dan
   dengan itu seluruh situs mati.
2. **Kegagalan tidak memberi notifikasi.** Run merah di tab Actions bukan
   alarm; tidak ada yang membuka tab itu.

**Perbaikan yang sekarang berlaku.**

| Perbaikan | Efek |
| --- | --- |
| Keep-alive jalan **paling awal**, dengan jalur cadangan REST | Situs tetap hidup walau dump mustahil |
| Backup selalu diarsipkan sebagai artifact GitHub | Ada backup nyata tanpa R2 sekalipun |
| Arsip diverifikasi sebelum diunggah (tabel inti harus ada) | Dump korup tidak menyamar sebagai backup |
| Kegagalan membuka issue otomatis | Gagal tidak bisa lagi senyap |
| Workflow `restore-drill.yml` bulanan | "Backup ada" dibuktikan dengan restore sungguhan |

**Pelajaran umum**: mekanisme yang gagal senyap lebih buruk daripada
tidak ada mekanisme, karena menciptakan rasa aman yang salah. Setiap
otomatisasi wajib punya jalur alarm, dan setiap alarm wajib punya jalan
pulih yang diuji.

### 2.1 Yang berjalan otomatis

| Sumber | Isi | Retensi | Tempat memeriksa |
| --- | --- | --- | --- |
| **GitHub Actions `backup.yml`** | `pg_dump -Fc` → artifact GitHub | 30 hari | tab Actions, workflow `backup` |
| **GitHub Actions `backup.yml`** (R2, bila dikonfigurasi) | salinan kedua di R2 | 30 hari | bucket R2 |
| **GitHub Actions `backup.yml`** (keep-alive) | REST/psql harian, mencegah pause | tidak berlaku | log workflow |
| **GitHub Actions `restore-drill.yml`** | restore dump terbaru ke Postgres sementara | bulanan | tab Actions, workflow `restore-drill` |
| Storage bucket Supabase | foto bukti | tidak dihapus otomatis | Dashboard → Storage |
| **Supabase backup otomatis** | **tidak ada pada paket Free** | tidak berlaku | tidak tersedia |

**Penting:** pada Supabase Free tidak ada backup dari platform dan tidak
ada PITR. Satu-satunya salinan adalah artifact dump, R2 bila dikonfigurasi,
dan ekspor bulanan bendahara.

`pg_dump` **tidak** dijalankan dari aplikasi. Ia berjalan di runner GitHub
Actions yang punya klien Postgres. Lihat [FREE-TIER.md](./FREE-TIER.md)
§4.1.

### 2.1.0 Secrets yang dibutuhkan

| Secret | Wajib | Isi |
| --- | --- | --- |
| `SUPABASE_DB_PASSWORD` | **disarankan** | **password database saja** (bukan API key). Workflow menyusun connection string sendiri. |
| `SUPABASE_DB_URL` | alternatif | connection string URI lengkap, bila Anda lebih suka menyalinnya utuh. |
| `SUPABASE_URL` | sudah terisi | `https://<ref>.supabase.co`, untuk keep-alive cadangan |
| `SUPABASE_ANON_KEY` | sudah terisi | anon key, untuk keep-alive cadangan |
| `R2_ENDPOINT`, `R2_BUCKET`, `R2_KEY_ID`, `R2_SECRET` | opsional | salinan kedua di Cloudflare R2 |

Tanpa `SUPABASE_DB_URL`, backup akan gagal dengan issue otomatis, tapi
**keep-alive tetap jalan** lewat REST sehingga situs tidak pause. Tanpa
`R2_*`, backup tetap ada sebagai artifact GitHub 30 hari.

#### `SUPABASE_DB_URL`: yang benar dan yang sering tertukar

Nilai ini **bukan** API key. Dashboard Supabase punya beberapa nilai
berbeda yang mudah tertukar:

| Yang dilihat di dashboard | Awalan | Boleh untuk `SUPABASE_DB_URL`? |
| --- | --- | --- |
| Connection string → **URI** | `postgresql://` | **Ya, ini yang dipakai** |
| Anon / publishable key | `eyJ...` atau `sb_publishable_` | Tidak |
| Service role / **secret key** | `eyJ...` atau `sb_secret_` | **Tidak pernah**. Ini kredensial rahasia penuh; jangan taruh di nama secret yang salah, jangan paste ke mana pun selain pengaturan server. |

Bentuk yang benar (password disamarkan):

```text
postgresql://postgres.<project-ref>:<DB_PASSWORD>@aws-1-<region>.pooler.supabase.com:5432/postgres
```

#### Cara termudah: hanya password

Cukup satu nilai, dan yang ini hampir mustahil tertukar:

```bash
gh secret set SUPABASE_DB_PASSWORD --repo <owner>/<repo>
```

Isinya **password database**: Supabase Dashboard → **Project Settings** →
**Database** → **Database password** (tombol reset bila lupa). Workflow
menyusun `postgresql://postgres.<ref>:<password>@<pooler-host>:5432/postgres`
sendiri.

#### Alternatif: connection string lengkap

Supabase Dashboard → **Project Settings** → **Database** →
**Connection string** → tab **URI** → salin, ganti `[YOUR-PASSWORD]`
dengan password database, lalu:

```bash
gh secret set SUPABASE_DB_URL --repo <owner>/<repo>
```

#### Yang berulang kali salah (kejadian 2026-12-05)

Dua kali `SUPABASE_DB_URL` diisi dengan **secret key** (`sb_secret_...`),
bukan connection string. Workflow sekarang menolak dan menyebut jenis
nilainya:

| Kalau isinya | Pesan |
| --- | --- |
| `sb_secret_...` | "Nilai berisi secret key" |
| `sb_publishable_...` | "Nilai berisi publishable key" |
| `eyJ...` | "Nilai berisi JWT (anon/service role key)" |
| `https://...` | "Nilai berisi URL https (halaman dashboard)" |

Pilihan `SUPABASE_DB_PASSWORD` ada justru karena connection string mudah
tertukar dengan nilai lain di dashboard yang sama.

Workflow menolak nilai yang tidak diawali `postgresql://`/`postgres://`
dengan pesan yang menyebut persis sebabnya, jadi salah paste tidak akan
lolos diam-diam.

Isi secret dengan:

```bash
gh secret set SUPABASE_DB_URL --repo <owner>/<repo>
# tempel connection string saat diminta
```

### 2.1.1 Peringatan project pausing

Supabase Free mem-pause proyek setelah 7 hari tanpa aktivitas database. Keep-alive harian di workflow `backup` mencegahnya. Bila tetap ter-pause:

1. Anda menerima email peringatan sekitar seminggu sebelumnya, lalu email konfirmasi pause.
2. Buka dashboard Supabase → organisation → proyek paused → **Resume project**.
3. Data dan konfigurasi kembali utuh. Batas restore adalah 1 tahun sejak pause.

Bila keep-alive dimatikan, situs akan mati setelah seminggu. Ini bukan kegagalan yang bisa diabaikan.

### 2.2 Cek bulanan

Alarm otomatis sudah ada: kegagalan backup membuka issue berjudul
**"Backup database gagal"**. Yang tetap perlu dilakukan manusia:

```bash
# 1. tidak ada issue "Backup database gagal" yang terbuka
gh issue list --repo <owner>/<repo> --search "Backup database gagal in:title" --state open

# 2. workflow backup sukses dalam 7 hari terakhir
gh run list --repo <owner>/<repo> --workflow backup --limit 7

# 3. drill restore terakhir sukses bulan ini
gh run list --repo <owner>/<repo> --workflow restore-drill --limit 1

# 4. (bila R2 dikonfigurasi) arsip mingguan ada dan ukurannya wajar
aws s3 ls s3://masjid-backup/db/ --endpoint-url "$BACKUP_S3_ENDPOINT" | tail -5
```

Yang diperiksa: tidak ada issue terbuka, ada run sukses tiap hari dalam
7 hari, drill bulan ini sukses, ukuran arsip tidak turun drastis.

### 2.3 Restore database

Dua lapis:

**Lapis 1, otomatis (`restore-drill.yml`, tanggal 3 tiap bulan).**
Mengunduh artifact dump terbaru yang sukses, me-restore ke Postgres 17
sementara di runner, lalu memeriksa:

- setiap tabel inti bisa dibaca;
- jumlah dana tidak nol (database masjid tanpa dana berarti backup tidak
  berguna);
- tidak ada transaksi tanpa `period_id`;
- `sum(amount)` transaksi terbit bisa dihitung.

Gagal membuka issue **"Uji restore backup gagal"**.

**Lapis 2, manual, sebelum serah terima dan saat drill otomatis gagal.**
Target proyek Supabase **dev**, bukan produksi.

```bash
# 1. unduh arsip (artifact GitHub atau R2)
gh run download <run-id> --repo <owner>/<repo> --dir artifacts
find artifacts -name '*.dump'

# 2. siapkan database target kosong (proyek dev Supabase)
export TARGET="postgresql://postgres:$DEV_DB_PASSWORD@db.$DEV_PROJECT_REF.supabase.co:5432/postgres"

# 3. restore
pg_restore --clean --if-exists --no-owner --no-privileges -d "$TARGET" ./restore-test.dump

# 4. verifikasi angka
psql "$TARGET" -c "select count(*) from transactions where deleted_at is null;"
psql "$TARGET" -c "select sum(amount) from transactions where type='income' and status='published';"
```

```bash
# 1. unduh arsip
aws s3 cp s3://masjid-backup/db/2026-11-30.dump ./restore-test.dump \
  --endpoint-url "$BACKUP_S3_ENDPOINT"

# 2. siapkan database target kosong (proyek dev Supabase)
export TARGET="postgresql://postgres:$DEV_DB_PASSWORD@db.$DEV_PROJECT_REF.supabase.co:5432/postgres"

# 3. restore
pg_restore --clean --if-exists --no-owner --no-privileges -d "$TARGET" ./restore-test.dump

# 4. verifikasi angka
psql "$TARGET" -c "select count(*) from transactions where deleted_at is null;"
psql "$TARGET" -c "select sum(amount) from transactions where type='income' and status='published';"
```

Bandingkan hasil langkah 4 dengan angka di halaman publik. Kalau berbeda, backup rusak atau restore tidak lengkap: **jangan** menganggap backup sehat.

### 2.4 Restore foto

Foto berada di Supabase Storage. Backup independen hanya tersedia bila `BACKUP_S3_*` juga menyinkronkan bucket. Bila belum, minimal jalankan sekali sebulan:

```bash
# butuh proyek sudah di-link (supabase link) dan SUPABASE_ACCESS_TOKEN di environment
supabase storage cp -r ss:///receipts ./backup-receipts-$(date +%F) --remote
```

Simpan di tempat terpisah dari database. Tanpa foto, bukti transaksi hilang meski angka masih ada.

---

## 3. Insiden

### 3.0 Login admin tidak berfungsi di produksi

Gejala: halaman login tampil, tombol Masuk ditekan, tidak terjadi apa pun
(tidak ada request, tidak ada pesan galat).

Penyebab paling mungkin: **CSP memblokir script inline**, sehingga Vue
tidak hidrasi. Periksa konsol browser: pesan berawalan "Refused to execute
inline script because it violates the following Content Security Policy
directive".

Jangan menebak; buktikan dengan:

```bash
E2E_BASE_URL_PRODUCTION=http://localhost:3100 \
  pnpm exec playwright test tests/e2e/csp-hydration.spec.ts
```

Test itu lulus hanya bila CSP yang berlaku memuat `script-src 'self'
'unsafe-inline'`. Lihat DECISIONS D35 untuk alasannya.

---

### 3.1 Kunci `service_role` diduga bocor

Urutan, jangan dibalik:

1. **Rotasi segera**: Supabase Dashboard → Settings → API → Reset `service_role` JWT secret.
2. Perbarui secret di Vercel dan Cloudflare, lalu redeploy.
3. Periksa `audit_logs` untuk aktivitas tidak wajar sejak waktu dugaan kebocoran.
4. Periksa log akses Storage untuk unduhan massal.
5. Ganti password admin dan aktifkan 2FA pada akun Supabase pemilik proyek.
6. Catat kejadian di `docs/INCIDENTS.md` (buat bila belum ada): waktu, temuan, tindakan.

`service_role` melewati RLS sepenuhnya. Kebocoran kunci ini setara akses penuh ke database.

### 3.2 Akun admin tidak bisa masuk

1. Reset password lewat Supabase Dashboard → Authentication → Users.
2. Bila `profiles.is_active = false`, aktifkan kembali lewat SQL:
   ```sql
   update profiles set is_active = true where id = '<uuid>';
   ```
3. Bila akun terhapus, buat ulang lewat dashboard lalu jalankan:
   ```sql
   insert into profiles (id, role, is_active, full_name)
   values ('<uuid-dari-auth-users>', 'admin', true, '<nama>')
   on conflict (id) do update set role = 'admin', is_active = true;
   ```

### 3.3 Laporan terbit salah

Ini yang paling mahal, karena laporan sudah publik.

1. **Jangan** edit data langsung di database. Itu merusak audit trail dan membuat snapshot tidak bisa direkonsiliasi.
2. Batalkan publish periode (admin), perbaiki data, tutup buku ulang, publish ulang.
3. `signature_hash` akan berubah. Catat alasan perubahan pada kolom `periods.notes` supaya pembaca tahu kapan dan mengapa laporan direvisi.
4. Umumkan revisi ke jamaah lewat kanal resmi masjid. Transparansi soal koreksi justru menambah kepercayaan.

### 3.4 Situs down

1. Cek status Supabase dan Vercel.
2. Cek halaman `/api/health` (dibuat di M4) yang melaporkan koneksi DB dan storage.
3. Bila penyedia bermasalah: aktifkan mode maintenance statis. Laporan bulan terakhir tetap bisa disajikan dari cache/CDN.
4. Data tetap aman selama database hidup; aplikasi mati tidak menghilangkan angka.
5. Bila proyek Supabase ter-pause karena keep-alive mati, lihat §2.1.1.

### 3.5 Vercel menonaktifkan deployment

Vercel Hobby dibatasi untuk penggunaan non-commercial, dan Vercel menyatakan deployment pada paket Hobby dapat dinonaktifkan tanpa pemberitahuan. Bila ini terjadi:

1. Unduh arsip terbaru dari R2, atau minta ekspor dari dashboard Supabase bila masih bisa diakses.
2. Deploy ke target lain yang sudah disiapkan: Vercel akun lain, Cloudflare Workers Paid ($5/bulan), atau VPS.
3. Karena aplikasi memakai Nitro dan Postgres standar, yang berubah hanya variabel environment dan preset build.
4. Sampaikan ke jamaah bahwa laporan tetap tersedia, dengan tautan baru.

Latihan pindah host sebaiknya dilakukan sekali sebelum serah terima, diukur apakah benar selesai dalam satu hari.

---

## 4. Pergantian pengurus

Saat bendahara berganti:

1. Buat akun baru untuk pengurus baru (email + password sementara).
2. Set `profiles.role` yang sesuai.
3. Nonaktifkan akun lama: `update profiles set is_active = false where id = '<uuid-lama>';` **Jangan hapus**, karena `audit_logs.actor_id` harus tetap bisa ditelusuri.
4. Serahkan arsip ekspor bulanan dan akses ke tempat penyimpanan backup.
5. Rotasi `service_role` hanya bila pengurus lama memegang akses teknis ke secret.

---

## 5. Batas yang perlu diketahui pengurus

Ditulis agar tidak ada ekspektasi salah:

| Hal | Kenyataan |
| --- | --- |
| Laporan yang sudah publish | tidak bisa dihapus, hanya bisa direvisi dengan jejak |
| Zakat | tidak bisa dikeluarkan lewat form pengeluaran biasa, harus lewat penyaluran |
| Backup platform | **tidak ada** pada Supabase Free; dump harian ke R2 adalah satu-satunya salinan otomatis |
| Project pausing | proyek Free di-pause setelah 7 hari tanpa aktivitas; keep-alive harian wajib hidup |
| Log | hanya tersimpan 1 hari pada paket Free, sehingga `audit_logs` di database yang jadi rujukan |
| Batas Vercel Hobby | hanya untuk penggunaan non-commercial, dan deployment dapat dinonaktifkan tanpa pemberitahuan |
| Saldo | tidak bisa diketik manual, selalu hasil hitung |
| Foto asli | tidak disimpan, hanya versi WebP yang sudah dikompres di browser |
| Nomor rekening donatur di nota | wajib diblur manual, sistem tidak mendeteksi otomatis |
| Backup | bergantung pada GitHub Actions dan R2; kalau keduanya berhenti, yang tersisa hanya ekspor bulanan di perangkat bendahara |
| Multi-masjid | tidak didukung; satu deployment untuk satu masjid |

---

## 5. Lampiran dan redaksi bukti

| Tugas | Frekuensi | Pelaksana |
| --- | --- | --- |
| Cek lampiran `pending` lebih dari 7 hari | mingguan | pengelola teknis |
| Blur bukti sebelum terbit | setiap unggah | bendahara |

### 5.1 Alur unggah bukti

1. Admin → Transaksi → baris transaksi → **Bukti**.
2. Pilih foto. Browser mengompresi otomatis (WebP, EXIF hilang).
3. Lampiran tersimpan berstatus `belum diblur, tidak terbit`.
4. Klik **Blur** pada lampiran, sapu area yang memuat nama donatur,
   nomor rekening, atau data pribadi lain.
5. Pilih **Sudah diblur, izinkan terbit** (ada sapuan) atau
   **Tanpa data pribadi, izinkan terbit** (nota bersih).
6. Terbitkan transaksi. Bukti tampil di halaman `/transaksi` publik.

### 5.2 Cron maintenance

Route `/api/cron/maintenance` dipanggil Vercel Cron harian dengan header
`Authorization: Bearer <NUXT_CRON_SECRET>`. Responsnya:

- `pendingAttachmentsOlderThan7Days`: lampiran yang belum diblur lebih
  dari 7 hari. Bendahara diingatkan; cron tidak mengubah statusnya.
- `periodsWithoutSnapshot`: periode closed/published tanpa snapshot.
  Bila tidak kosong, laporan bulan itu tidak bisa dipercaya sampai
  diperbaiki.

Bila respons bukan 200, periksa log workflow backup yang sama: keduanya
berbagi jaring pengaman.

### 5.3 Penambahan migrasi 2026-11-29

| Migrasi | Isi |
| --- | --- |
| `20261128224044_rpc_permissions` | `close_period`/`publish_period` hanya service role |
| `20261128224735_receipts_bucket_storage` | bucket `receipts` privat + policy |
| `20261128231032_attachment_read_policy_fix_storage` | policy baca memakai fungsi security definer |

---

## 6. Modul zakat

| Tugas | Frekuensi | Pelaksana |
| --- | --- | --- |
| Daftarkan mustahik baru | saat ada penerima baru | bendahara |
| Catat penyaluran | setiap zakat disalurkan | bendahara |
| Aktifkan/nonaktifkan mustahik | saat penerima berubah status | bendahara |

### 6.1 Menambah mustahik

1. Admin → **Zakat** → Tambah mustahik.
2. Isi nama, pilih asnaf, NIK 16 digit (opsional), alamat dan telepon bila perlu.
3. NIK disimpan **terenkripsi di database** dan tidak tampil di daftar.
   Untuk memeriksa, tekan **Lihat NIK**; hanya empat digit terakhir yang
   ditampilkan, dan tombol **Sembunyikan NIK** mengembalikannya.

**Bila NIK ditolak dengan "kunci enkripsi NIK belum disiapkan"**: kunci
di `private.nik_key` hilang atau kosong. Ini kegagalan yang disengaja,
bukan bug: NIK tidak disimpan sama sekali daripada tersimpan terbaca.
Pulihkan dengan menjalankan migrasi seed kunci, jangan mengisi kolom
`nik_encrypted` manual.

### 6.2 Mencatat penyaluran

1. Pada baris mustahik, tekan **Salurkan**, atau tombol **Catat penyaluran**.
2. Pilih dana zakat, mustahik, isi nominal dan tanggal.
3. Sistem membuat satu transaksi pengeluaran "Penyaluran Zakat" di dana
   itu. Angka laporan penyaluran dan laporan kas tidak bisa berbeda (B4).

Penyaluran **ditolak** bila periodenya sudah ditutup. Catat di bulan
berjalan, atau buka penyesuaian di periode berikutnya dengan catatan.
Pengeluaran zakat manual **tidak mungkin** dibuat dari halaman
Transaksi; satu-satunya pintu keluar uang zakat adalah penyaluran.

### 6.3 Yang tampil ke publik

Laporan bulanan menampilkan ringkasan per asnaf (jumlah penerima dan
nominal) **hanya setelah periode terbit**. Nama penerima tidak pernah
tampil di halaman publik mana pun.

---

## 7. Impor, ekspor, galeri

### 7.1 Impor transaksi

1. Admin → **Impor**.
2. Pilih **Berkas CSV** atau **Google Sheets**.
   - CSV: maksimum 5 MB. Header dikenali otomatis (Tanggal, Dana,
     Kategori, Jenis, Nominal, Keterangan, Donatur, Metode).
   - Google Sheets: bagikan "siapa pun yang memiliki tautan", lalu tempel
     URL. Hanya `docs.google.com` yang diterima.
3. **Pratinjau** menampilkan pemetaan kolom, jumlah baris valid,
   bermasalah, dan duplikat.
4. Perbaiki baris bermasalah **di berkasnya**. Impor tidak membuat dana
   atau kategori yang tidak ada; buat dulu di halaman Dana.
5. **Simpan N baris**. Baris masuk sebagai **draft**; periksa dan
   terbitkan di halaman Transaksi.

Impor ulang berkas yang sama aman: baris yang sudah ada dikenali sebagai
duplikat dan dilewati.

**Batalkan impor**: belum ada tombolnya. Bila perlu membatalkan, hapus
transaksi dengan `import_batch_id` yang sama selama periodenya belum
ditutup, lalu tandai batch gagal di `import_batches`.

### 7.2 Ekspor

| Format | Isi | Catatan |
| --- | --- | --- |
| CSV | transaksi, filter dana/tanggal | memuat nama donatur, simpan di tempat aman |
| XLSX | sheet Ringkasan (saldo per dana) + Transaksi | nominal sebagai angka, bisa dijumlahkan |
| JSON | semua tabel | arsip mandiri, janji anti-lock-in |
| PDF / cetak | laporan bulanan | tombol **Cetak / simpan PDF** di halaman laporan, sudah A4 |

### 7.3 Galeri

Foto bukti transaksi **tidak** otomatis masuk galeri. Untuk menampilkan
foto kegiatan:

1. Admin → Transaksi → **Bukti** pada transaksi terkait.
2. Unggah foto, selesaikan redaksinya (blur atau "tanpa data pribadi").
3. Tekan **Tampilkan di galeri**.
4. Terbitkan transaksinya. Foto baru muncul di `/galeri` setelah itu.

Untuk mengeluarkan foto dari galeri, tekan **Keluarkan dari galeri**;
perubahan langsung berlaku tanpa menunggu terbit ulang.
