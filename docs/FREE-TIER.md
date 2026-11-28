# Target Biaya Nol: Batas Nyata dan Konsekuensinya

Semua angka di dokumen ini diambil dari dokumentasi resmi pada 2026-11-28, bukan dari ingatan.
Versi: 0.1

---

## 1. Ringkasan keputusan

Biaya nol **bisa** dicapai, dengan tiga syarat yang tidak bisa dinegosiasikan:

1. **Backup harus dibuat sendiri.** Supabase Free tidak punya backup otomatis sama sekali.
2. **Deploy utama hanya satu target.** Vercel Hobby, bukan Vercel + Cloudflare.
3. **Foto dibatasi ketat.** 1 GB storage dan 5 GB egress per bulan.

Ketiganya mengubah keputusan D7 dan menambah pekerjaan wajib ke D14.

---

## 2. Batas terverifikasi

### 2.1 Supabase Free

| Sumber daya | Batas | Cukup untuk masjid? |
| --- | --- | --- |
| Database | 500 MB | ya, data teks ledger sangat kecil |
| Storage | 1 GB | ya, sekitar 6.600 foto pada 150 KB |
| Egress | 5 GB/bulan | **perlu dijaga**, lihat §4.3 |
| Auth MAU | 50.000 | jauh lebih dari cukup |
| Proyek aktif | 2 | cukup: prod + dev |
| Retensi log | 1 hari | kurang untuk investigasi insiden |
| **Backup otomatis** | **tidak ada** | **masalah utama** |
| **PITR** | **tidak ada** | tidak ada titik pulih |

**Project pausing**: proyek Free yang tidak ada aktivitas database selama 7 hari akan di-pause. Bisa di-restore sampai 1 tahun. Aktivitas ringan beberapa request per hari sudah cukup mencegah pause. Ada email peringatan sekitar seminggu sebelumnya.

Yang **tidak** termasuk di Free: custom SMTP untuk email auth tanpa branding Supabase, custom domain, log drains, MFA lanjutan, dukungan email.

### 2.2 Vercel Hobby

| Sumber daya | Batas |
| --- | --- |
| Function invocation | 1.000.000/bulan |
| Fast Data Transfer | 100 GB/bulan |
| Active CPU | 4 jam/bulan |
| Durasi fungsi maksimum | 300 detik |
| Deployment | 100/hari |

**Batasan yang paling penting**, dikutip dari Terms of Service bagian 4:

> "You shall only use the Services under a Hobby plan for your personal or non-commercial use."

Vercel juga menyatakan deployment di Hobby dapat dinonaktifkan atau dihentikan tanpa pemberitahuan.

**Tafsiran untuk masjid**: masjid adalah entitas nirlaba, tidak menjual barang atau jasa, dan laporan keuangannya publik. Ini masuk kategori non-commercial. Tapi ini tafsiran saya, bukan jaminan dari Vercel. Risikonya nyata: sistem pencatatan keuangan bisa dimatikan tanpa pemberitahuan.

### 2.3 Cloudflare Workers Free

| Sumber daya | Batas |
| --- | --- |
| Request | 100.000/hari |
| **CPU time per request** | **10 ms** |
| Memori | 128 MB |
| Cron Trigger | 5 per akun |
| Subrequest | 50 per invocation |

**10 ms CPU per request adalah penghalang keras untuk Nuxt SSR.** Render satu halaman Nuxt dengan data dari database biasanya memakan 20 sampai 100 ms CPU. Pada paket gratis, request yang melewati batas akan gagal atau dibatasi. Ini bukan angka yang bisa diakali dengan optimasi.

Kesimpulan: **Nuxt SSR dengan Supabase tidak bisa dijalankan andal di Cloudflare Workers Free.** Perlu paket Paid ($5/bulan) untuk CPU 30 detik, atau arsitektur yang tidak melakukan SSR.

### 2.4 Cloudflare R2 Free

| Sumber daya | Batas |
| --- | --- |
| Storage | 10 GB-month (Standard saja) |
| Class A (tulis) | 1 juta/bulan |
| Class B (baca) | 10 juta/bulan |
| Egress | gratis |

Catatan: pemakaian dibulatkan ke atas per unit billing. Apakah R2 memerlukan metode pembayaran saat aktivasi **belum terverifikasi**; periksa saat mendaftar.

### 2.5 GitHub Actions

| Hal | Batas |
| --- | --- |
| Repo **publik** | gratis, tidak memotong kuota |
| Repo privat, Free | $12 kredit compute/bulan, sekitar 2.000 menit Linux |
| Artifact storage | 500 MB, digabung dengan Packages |
| Cache | 10 GB per repo |

Backup harian 2 menit per run = sekitar 60 menit/bulan. Muat di kuota mana pun.

---

## 3. Stack gratis yang direkomendasikan

| Lapisan | Layanan | Alasan |
| --- | --- | --- |
| Hosting | **Vercel Hobby** | SSR Nuxt jalan tanpa penyesuaian, 1 juta invocation cukup |
| Database + Auth + Storage | **Supabase Free** | satu layanan, Postgres asli, RLS, Auth |
| Backup | **GitHub Actions → R2** | menggantikan backup Supabase yang tidak ada |
| CI/CD | **GitHub Actions** (repo publik) | gratis penuh |
| Domain | subdomain `*.vercel.app` | gratis; domain sendiri berbayar tahunan |
| Monitoring | UptimeRobot free (50 monitor, 5 menit) | cukup |

Total biaya bulanan: **Rp 0**.

Yang **dibuang** dari rencana sebelumnya:

| Sebelumnya | Sekarang | Alasan |
| --- | --- | --- |
| Vercel + Cloudflare dua target | Vercel saja | CPU 10 ms Workers Free tidak cukup untuk SSR |
| Backup via Supabase dashboard | Backup via GitHub Actions | Supabase Free tidak punya backup |
| Export XLSX/PDF di server | Export di klien | hemat CPU dan egress |
| Semua foto resolusi penuh | Thumbnail 30 KB + asli saat diklik | jaga egress 5 GB |

---

## 4. Mitigasi wajib

### 4.1 Backup: bukan opsional lagi

Supabase Free tidak punya backup. Kalau database rusak atau terhapus, **data hilang permanen**. Satu-satunya jaring pengaman adalah dump sendiri.

```yaml
# .github/workflows/backup.yml
name: backup
on:
  schedule: [{ cron: '0 18 * * *' }]   # 01:00 WIB
  workflow_dispatch:
jobs:
  dump:
    runs-on: ubuntu-latest
    steps:
      - run: sudo apt-get update && sudo apt-get install -y postgresql-client
      - run: |
          pg_dump -Fc --no-owner --no-privileges "$SUPABASE_DB_URL" > "db-$(date -u +%F).dump"
        env: { SUPABASE_DB_URL: '${{ secrets.SUPABASE_DB_URL }}' }
      - run: |
          aws s3 cp "db-$(date -u +%F).dump" \
            "s3://$BUCKET/db/db-$(date -u +%F).dump" \
            --endpoint-url "$ENDPOINT"
        env:
          AWS_ACCESS_KEY_ID: ${{ secrets.R2_KEY_ID }}
          AWS_SECRET_ACCESS_KEY: ${{ secrets.R2_SECRET }}
          BUCKET: ${{ secrets.R2_BUCKET }}
          ENDPOINT: ${{ secrets.R2_ENDPOINT }}
```

Aturan tambahan:

1. **Alert bila workflow gagal.** Tanpa itu, backup mati diam-diam dan baru ketahuan saat dibutuhkan.
2. **Uji restore sebulan sekali**, bukan sekali sebelum serah terima. Tanpa uji, arsip hanya asumsi.
3. **Ekspor manual oleh bendahara setiap tutup buku.** Ini lapisan ketiga yang tidak bergantung pada layanan mana pun.

Tiga lapis: Supabase Storage (foto), R2 (dump harian), dan file di perangkat bendahara (ekspor bulanan).

### 4.2 Pencegahan pause

Workflow harian yang sama sekaligus menghangatkan database:

```yaml
      - run: psql "$SUPABASE_DB_URL" -c "select 1;"
```

Satu query per hari cukup. Kalau tetap ter-pause, restore tersedia sampai 1 tahun, jadi bukan kehilangan data, hanya downtime.

### 4.3 Menjaga egress 5 GB dan storage 1 GB

Anggaran per foto:

| Varian | Ukuran | Dipakai di |
| --- | --- | --- |
| Thumbnail | 30 KB | daftar transaksi, galeri |
| Asli (WebP) | 150 KB | hanya saat diklik |

Dengan asumsi 200 transaksi/bulan dan 1 foto per transaksi, setahun = 2.400 foto = 360 MB. Aman dalam 1 GB untuk 2 sampai 3 tahun.

Egress: 1.000 kunjungan/bulan dengan 20 thumbnail = 600 MB. Aman. Risiko muncul bila ada yang mengunduh semua foto; mitigasi dengan signed URL berumur pendek dan `Cache-Control` panjang pada thumbnail.

**Aturan produk yang perlu diputuskan**: batasi 1 foto per transaksi, atau izinkan banyak foto dengan konsekuensi storage habis lebih cepat. Saya sarankan 3 foto maksimum.

### 4.4 Risiko non-commercial Vercel

Mitigasi yang tersedia tanpa biaya:

1. **Arsitektur portabel.** Nitro dan Postgres standar, tidak ada fitur Vercel khusus. Pindah ke Cloudflare Paid ($5) atau VPS murah = ubah config, bukan tulis ulang.
2. **Backup harian** memastikan data tidak ikut hilang bila akun dinonaktifkan.
3. **Siapkan jalur cadangan**: `docs/RUNBOOK.md` perlu satu bagian "pindah host dalam 1 hari".

Kalau kamu ingin benar-benar bebas dari risiko ini tanpa biaya, satu-satunya jalur adalah **Cloudflare Pages dengan halaman publik yang di-prerender** dan admin yang dijalankan lokal. Itu menambah kompleksitas dan menghilangkan kemudahan input dari HP. Saya tidak menyarankannya untuk MVP.

---

## 5. Alternatif bila anggaran nol mutlak dan risiko Vercel tidak diterima

| Opsi | Biaya | Kelebihan | Kekurangan |
| --- | --- | --- | --- |
| Vercel Hobby (rekomendasi) | 0 | paling sederhana | klausul non-commercial |
| Cloudflare Workers Paid | $5/bln | CPU 30 detik, kuota besar | tidak gratis |
| VPS lokal/rumah + Cloudflare Tunnel | 0 (listrik) | kendali penuh | butuh perangkat menyala, maintenance |
| Cloudflare Pages + prerender | 0 | gratis, tahan beban | admin terbatas, tanpa SSR |

Opsi VPS rumah layak dipertimbangkan bila ada mini PC atau Raspberry Pi yang bisa dinyalakan terus. Tapi itu memindahkan biaya ke listrik dan waktu perawatan, dan backup tetap wajib.

---

## 6. Dampak ke dokumen lain

| Dokumen | Perubahan |
| --- | --- |
| `SPEC.md` §9.1 | Cloudflare dihapus dari target MVP; 10 ms CPU sebagai alasan |
| `SPEC.md` §10 | Backup: Supabase Free tidak menyediakan, diganti GitHub Actions + R2 |
| `IMPLEMENTATION.md` §9 | Workflow backup ditambahkan, keep-alive disatukan |
| `RUNBOOK.md` §2 | Prosedur backup dan restore disesuaikan, uji restore bulanan |
| `DECISIONS.md` | D17 ditambahkan, D7 dan D14 direvisi |
