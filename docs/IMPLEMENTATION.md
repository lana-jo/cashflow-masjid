# Panduan Implementasi

Turunan teknis dari [SPEC.md](./SPEC.md). Dokumen ini yang dipakai saat menulis kode.
Versi: 0.1 · 2026-11-28

Status verifikasi: toolchain di mesin ini sudah dicek langsung (§1). Versi paket dari registry npm, bukan tebakan.

---

## 1. Toolchain: hasil verifikasi

| Alat | Versi terpasang | Status |
| --- | --- | --- |
| Node.js | 26.12.1 | siap |
| pnpm | 12.18.0 | siap, dipakai sebagai package manager |
| Supabase CLI | 3.1.0 | siap |
| git | 2.53.0 | siap |
| Docker / Podman | **tidak ada** | **menghalangi `supabase start`** |
| psql | tidak ada | mempengaruhi opsi backup lokal |

Versi paket terbaru saat dokumen ini ditulis:

| Paket | Versi |
| --- | --- |
| nuxt | 4.7.0 |
| @nuxt/ui | 4.13.1 |
| @nuxtjs/i18n | 10.7.0 |
| @supabase/supabase-js | 2.119.2 |
| tailwindcss | 4.3.5 |
| vitest | 5.1.2 |
| @playwright/test | 1.65.1 |
| wrangler | 4.169.0 |
| typescript | 7.0.2 |

Catatan: `@nuxtjs/i18n` 10.x dan `@nuxt/ui` 4.x ditulis untuk Nuxt 4, tetapi kompatibilitasnya harus dibuktikan dengan `nuxt prepare` dan `vue-tsc` setelah bootstrap, bukan diasumsikan. Kalau salah satu gagal, turunkan satu mayor dan catat di DECISIONS.md.

### 1.1 Dampak tidak adanya Docker

`supabase start` menjalankan stack lokal di container. Tanpa Docker, perintah itu gagal. Tiga pilihan:

| Opsi | Cara | Trade-off |
| --- | --- | --- |
| **A. Proyek Supabase remote khusus dev** (rekomendasi) | satu proyek Supabase gratis terpisah dari produksi, migrasi lewat `supabase db push --remote` | tidak perlu Docker, tapi butuh jaringan dan disiplin memisahkan kunci |
| B. Pasang Docker/Podman | `sudo apt-get install -y docker.io` lalu `supabase start` | paling mendekati produksi, butuh akses root dan ~2GB disk |
| C. Postgres lokal via apt | `sudo apt-get install -y postgresql` lalu arahkan `supabase db push --db-url` | tanpa Docker, tapi ekstensi Supabase (pgcrypto, pg_net, storage schema) harus disiapkan manual |

Saya sarankan **A** untuk mulai, dan **B** sebelum P0 selesai, karena RLS dan trigger harus diuji pada Postgres yang sama dengan produksi. Uji RLS tidak boleh dilakukan pada database produksi.

---

### 1.2 Konsekuensi syarat "semua gratis"

Syarat biaya nol mengubah tiga hal di dokumen ini. Rincian verifikasi ada di [FREE-TIER.md](./FREE-TIER.md).

| Hal | Sebelum | Sekarang |
| --- | --- | --- |
| Target deploy | Vercel + Cloudflare | Vercel Hobby saja (§1.2.1) |
| Backup | mengandalkan platform | GitHub Actions + R2, wajib |
| Foto | resolusi penuh | thumbnail 30 KB + asli saat diklik |

#### 1.2.1 Kenapa Cloudflare dibatalkan

Workers Free dibatasi **10 ms CPU per request**. SSR Nuxt dengan query database umumnya memakai 20 sampai 100 ms CPU. Ini bukan batas yang bisa ditembus optimasi. Paket Paid ($5/bulan) membuka 30 detik CPU, tetapi melanggar syarat biaya nol.

Preset `cloudflare_module` tetap ditulis di config supaya pindah nanti hanya mengubah `DEPLOY_TARGET`, tanpa menulis ulang.

#### 1.2.2 Anggaran storage dan egress

Supabase Free: 1 GB storage, 5 GB egress/bulan.

| Varian | Ukuran | Kapan dikirim |
| --- | --- | --- |
| Thumbnail | 30 KB | daftar transaksi, galeri, laporan |
| Asli (WebP) | 150 KB | hanya saat pengguna mengklik |

Batas 3 foto per transaksi. Dengan 200 transaksi/bulan, setahun = 2.400 foto = 360 MB, aman untuk 2 sampai 3 tahun.

---

## 2. Bootstrap proyek

**Prasyarat yang tidak boleh dilewat**: direktori proyek ini berada di mount NTFS dengan opsi `noexec`, sehingga biner di `node_modules/.bin` dan modul `.node` tidak bisa dieksekusi. Tanpa langkah berikut, `pnpm install` gagal di `postinstall` (`nuxt: Permission denied`) lalu di `rolldown` (`Cannot find native binding`). Latar dan alasan lengkap ada di [DECISIONS.md](./DECISIONS.md) D18.

```bash
cd /run/media/mrj/DATA/PROJECT/WEB/FRAMEWORK/NUXTJS/keuangan-masjid

# 1. node_modules di ext4, symlink dari direktori proyek
mkdir -p /home/mrj/.local/share/keuangan-masjid/node_modules
ln -sfn /home/mrj/.local/share/keuangan-masjid/node_modules node_modules

# 2. store pnpm juga di ext4 (tertulis di pnpm-workspace.yaml)
# 3. baru pasang dependensi
pnpm install
```

`pnpm-workspace.yaml` memuat `onlyBuiltDependencies: [esbuild, vue-demi]`. Tanpa itu pnpm 12 berhenti dengan `ERR_PNPM_IGNORED_BUILDS`.

Bila `node_modules` terhapus, `rm -rf node_modules` menghapus symlink dan bukan isinya di ext4, jadi ulangi langkah 1 sebelum `pnpm install`.

`nuxi init` tidak dipakai karena menolak direktori tidak kosong dan `--force` berisiko menimpa dokumen. Berkas scaffold ditulis manual: `package.json`, `nuxt.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `app/`, `i18n/locales/`.

`supabase init` membuat folder `supabase/` dengan `config.toml`.


### 2.1 `nuxt.config.ts` awal

```ts
export default defineNuxtConfig({
  modules: ['@nuxt/ui', '@nuxtjs/i18n', '@nuxt/eslint'],
  css: ['~/assets/css/main.css'],
  runtimeConfig: {
    supabaseServiceRoleKey: '',
    cronSecret: '',
    gsheetAllowedHost: 'docs.google.com',
    public: {
      supabaseUrl: '',
      supabaseAnonKey: ''
    }
  },
  i18n: {
    defaultLocale: 'id',
    strategy: 'prefix_except_default',
    locales: [
      { code: 'id', language: 'id-ID', file: 'id.json', name: 'Indonesia' },
      { code: 'en', language: 'en-US', file: 'en.json', name: 'English' }
    ]
  },
  nitro: { preset: process.env.DEPLOY_TARGET === 'cloudflare' ? 'cloudflare_module' : undefined }
})
```

Nuxt 4 memakai direktori `app/` sebagai sumber aplikasi, sehingga `compatibilityVersion: 4` tidak perlu ditulis lagi. `preset` dibiarkan `undefined` di Vercel karena Vercel mendeteksi sendiri.

Token desain dari [design-system](../design-system/keuangan-masjid.md) masuk `app/assets/css/main.css` sebagai blok `@theme` Tailwind 4, bukan nilai literal di komponen. Tiga hal yang wajib ada di sana: 12 token warna, tiga keluarga font, dan `font-variant-numeric: tabular-nums` untuk elemen angka.


---

## 3. Urutan migrasi

Satu migrasi, satu tanggung jawab. Jangan gabung, karena rollback selektif nanti tidak mungkin.

| # | Berkas | Isi |
| --- | --- | --- |
| 01 | `_extensions.sql` | skema `private` untuk helper |
| 02 | `_extensions_supabase.sql` | `pgcrypto`, `pg_trgm`. Terpisah karena tidak ada di Postgres polos |
| 03 | `_enums.sql` | `fund_kind`, `tx_direction`, `tx_type`, `tx_status`, `period_status`, `asnaf`, `redaction_status`, `import_source` |
| 04 | `_helpers.sql` | `private.set_updated_at()` |
| 05 | `_settings.sql` | `mosque_settings`, `bank_accounts` |
| 06 | `_profiles.sql` | `profiles` (FK ke `auth.users`), `private.is_admin()` |
| 07 | `_funds_categories.sql` | `funds`, `categories`, unique `(fund_id, id)`, trigger kategori "Saldo Awal" |
| 08 | `_periods.sql` | `periods`, `period_fund_snapshots` |
| 09 | `_transactions.sql` | `transactions`, FK komposit, index, trigger B2/B3/B4/B5/B6 |
| 10 | `_close_period.sql` | `close_period()`, `publish_period()`, B8 dan B9 |
| 11 | `_attachments.sql` | `attachments`, batas 3 foto, B7 |
| 12 | `_search_index_supabase.sql` | index GIN `gin_trgm_ops`, butuh `pg_trgm` |
| 13 | `_rls.sql` | semua policy, `revoke all` dari anon |

Nama berkas memakai timestamp (`20261128090001_...`), bukan nomor urut dua digit, karena Supabase CLI hanya menerima format itu dan `10_` akan terurut sebelum `2_` secara leksikografis.

**Dua koreksi dari urutan rencana awal.** Keduanya ditemukan saat migrasi benar-benar dijalankan, bukan saat menulis:

1. **Policy dipisah ke migrasi 13.** Rencana awal menaruh policy di migrasi pembuatan tabelnya. Itu gagal: policy di `04_settings.sql` memanggil `private.is_admin()` yang baru ada setelah `profiles` dibuat di `05`. Memisahkan policy ke satu migrasi akhir menghilangkan seluruh kelas masalah urutan ini.
2. **`private.is_admin()` pindah dari `03_helpers.sql` ke `06_profiles.sql`.** SQL function memvalidasi tabel yang dibacanya saat `create`, jadi ia tidak bisa dibuat sebelum `profiles` ada.

Aturan: **setiap migrasi harus bisa dijalankan dua kali tanpa efek samping** untuk bagian seed (`on conflict do nothing`), karena `supabase db push` bisa diulang.

Index minimum:

```sql
create index on transactions (period_id, status);
create index on transactions (fund_id, occurred_on desc);
create index on transactions (category_id);
create index on transactions (occurred_on) where deleted_at is null;
create index on transactions using gin (description gin_trgm_ops);
create unique index on transactions (transfer_id, type) where transfer_id is not null;
```

Index terakhir menegakkan B5: satu `transfer_out` dan satu `transfer_in` per `transfer_id`.

---

## 4. Kontrak uang

Satu modul, tanpa pengecualian.

```ts
// shared/money.ts
const SUFFIX = { rb: 1_000, ribu: 1_000, k: 1_000, jt: 1_000_000, juta: 1_000_000 }

export function parseAmount(input: string): bigint | null {
  const s = input.trim().toLowerCase().replace(/\s/g, '')
  const m = s.match(/^(\d[\d.,]*?)\s*(rb|ribu|k|jt|juta)?$/)
  if (!m) return null
  let digits = m[1].replace(/[.,]/g, '')
  if (!/^\d+$/.test(digits)) return null
  const mult = m[2] ? SUFFIX[m[2] as keyof typeof SUFFIX] : 1
  const value = BigInt(digits) * BigInt(mult)
  return value > 0n && value <= 1_000_000_000_000n ? value : null
}

export function formatIDR(v: bigint, locale: 'id' | 'en'): string {
  const n = Number(v)
  if (!Number.isSafeInteger(n)) throw new Error('amount out of display range')
  return new Intl.NumberFormat(locale === 'id' ? 'id-ID' : 'en-US', {
    style: 'currency', currency: 'IDR', maximumFractionDigits: 0
  }).format(n)
}
```

Batas atas 1 triliun dipilih agar selalu aman dikonversi ke `Number` untuk tampilan. Agregasi tetap di SQL:

```sql
create view v_public_balances as
select f.id, f.code, f.name, f.name_en,
       coalesce(sum(case when t.type in ('income','opening','transfer_in')
                         then t.amount else -t.amount end), 0)::bigint as balance
from funds f
left join transactions t
  on t.fund_id = f.id and t.status = 'published' and t.deleted_at is null
where f.is_active
group by f.id;
```

`sum(bigint)` mengembalikan `numeric`. Cast `::bigint` eksplisit supaya supabase-js mengirim string dan aplikasi memakai `BigInt(string)`, bukan `Number`.

---

## 5. Auth dan guard

1. `server/middleware/admin-guard.ts`: untuk path `/api/admin/**`, verifikasi JWT dari cookie lewat `supabase.auth.getUser()`, lalu cek `profiles.role`.
2. Klien server memakai service role **hanya** setelah guard lolos. Kalau guard gagal, 401 sebelum menyentuh database.
3. Semua mutasi memeriksa header `Origin` terhadap allowlist `runtimeConfig.public.siteUrl`.
4. Form memakai `zod` di client dan server; server adalah otoritas.

```ts
// server/utils/supabase-admin.ts
import { createClient } from '@supabase/supabase-js'

export function useAdminClient() {
  const cfg = useRuntimeConfig()
  return createClient(cfg.public.supabaseUrl, cfg.supabaseServiceRoleKey, {
    auth: { persistSession: false }
  })
}
```

Jangan pernah mengimpor modul ini dari `app/`. Tambahkan aturan ESLint `no-restricted-imports` untuk mencegahnya.

---

## 6. Pipeline unggah

```text
[admin memilih foto]
  → canvas: resize sisi terpanjang 1600px, encode WebP q=0.8
  → EXIF hilang karena canvas hanya membawa piksel
  → editor blur (wajib, status pending → redacted/no_pii)
  → POST /api/admin/attachments (multipart)
  → server: cek magic bytes, ukuran ≤ 5MB, dimensi ≥ 400px
  → storage.from('receipts').upload(`{yyyy}/{uuid}.webp`)
  → insert attachments
```

Tampilan publik memakai `createSignedUrl(path, 60 * 10)`. Cache URL di memori selama 8 menit.

Validasi magic bytes tanpa dependensi native:

```ts
const head = new Uint8Array(await file.slice(0, 12).arrayBuffer())
const isWebp = head[0] === 0x52 && head[8] === 0x57 && head[9] === 0x45 &&
               head[10] === 0x42 && head[11] === 0x50
if (!isWebp) throw createError({ statusCode: 415 })
```

---

## 7. i18n

- `i18n/locales/id.json` dan `en.json`, nama kunci semantik (`report.openingBalance`, bukan `text1`).
- Nama dana dan kategori dari database, dipilih dengan `locale === 'en' && name_en ? name_en : name`.
- Format uang dan tanggal lewat `useLocale()` + `Intl`, bukan helper buatan sendiri.
- Uji: snapshot halaman `/` dan `/en` pada data yang sama, pastikan angka identik dan hanya label berbeda.

---

## 8. Impor

Komponen: `ImportWizard` dengan empat langkah (sumber, pemetaan, pratinjau, hasil).

```ts
// shared/import/mapping.ts
export type ColumnRole =
  | 'occurred_on' | 'amount' | 'direction' | 'fund' | 'category'
  | 'description' | 'method' | 'reference_no' | 'ignore'
```

Ketentuan implementasi:

1. Parsing CSV: deteksi delimiter (`;` vs `,`) dari 5 baris pertama; hormati BOM.
2. XLSX: baca dengan `xlsx` (SheetJS), batas 5.000 baris dan 5 MB.
3. Google Sheets: hanya `https://docs.google.com/spreadsheets/d/{id}` dengan opsi `gid`; URL dinormalisasi ke `export?format=csv&gid=...`; `redirect: 'manual'`; tolak jika `Location` bukan `docs.google.com` atau `*.googleusercontent.com`.
4. Semua baris divalidasi zod. Galat dikumpulkan per baris dengan nomor baris asli.
5. Commit: satu `rpc('import_transactions', { payload })` yang berjalan dalam satu transaksi Postgres.
6. Duplikat dicek dengan `md5(occurred_on || amount || fund_id || lower(regexp_replace(description,'\s+','','g')))`.
7. Batal impor: `delete from transactions where import_batch_id = $1 and period masih open`.

---

## 9. Cron dan backup: koreksi dari SPEC §10

**Koreksi penting.** SPEC §10 menyebut `pg_dump` harian lewat cron Vercel/Cloudflare. Itu tidak bisa dijalankan: `pg_dump` adalah biner Postgres, tidak tersedia di runtime serverless maupun Workers, dan durasi fungsinya juga tidak cukup untuk dump penuh.

Desain yang benar:

| Mekanisme | Pelaksana | Isi |
| --- | --- | --- |
| Backup harian | **GitHub Actions cron** (`schedule: '0 18 * * *'`) dengan `postgresql-client` di runner | `pg_dump -Fc` → unggah ke R2 → hapus arsip > 30 hari |
| Keep-alive | workflow yang sama | `select 1` sekali sehari, mencegah project pausing |
| Route `/api/cron/maintenance` | Vercel Cron | hanya tugas ringan: cek integritas snapshot, tandai lampiran `pending` lebih dari 7 hari |

**Tidak ada backup cepat.** Supabase Free tidak menyediakan backup otomatis maupun PITR (terverifikasi dari halaman pricing). Jadi dump harian adalah satu-satunya jaring pengaman di sisi infrastruktur.

Batas platform yang relevan (terverifikasi):

- **Vercel Cron Hobby: hanya sekali per hari.** Ekspresi lebih sering gagal saat deploy. Presisi ±59 menit.
- **Supabase Free: project di-pause setelah 7 hari tanpa aktivitas database.** Restore tersedia sampai 1 tahun. Keep-alive harian sudah cukup mencegahnya.

Karena itu route cron harus idempoten dan tidak bergantung pada jam eksekusi yang presisi.

Contoh workflow lengkap ada di [FREE-TIER.md](./FREE-TIER.md) §4.1.

---

## 10. CI/CD

`.github/workflows/ci.yml`:

```yaml
name: ci
on: [push, pull_request]
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 12 }
      - uses: actions/setup-node@v4
        with: { node-version: 24, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm nuxt prepare
      - run: pnpm exec vue-tsc --noEmit
      - run: pnpm lint
      - run: pnpm vitest run --coverage
      - run: pnpm build
```

`.github/workflows/db.yml` (hanya saat `supabase/migrations/**` berubah):

```yaml
name: db
on:
  push:
    branches: [main]
    paths: ['supabase/migrations/**']
jobs:
  migrate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: supabase/setup-cli@v1
        with: { version: latest }
      - run: supabase link --project-ref "$SUPABASE_PROJECT_REF" --password "$SUPABASE_DB_PASSWORD"
        env:
          SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
          SUPABASE_PROJECT_REF: ${{ secrets.SUPABASE_PROJECT_REF }}
          SUPABASE_DB_PASSWORD: ${{ secrets.SUPABASE_DB_PASSWORD }}
      - run: supabase db push --remote
```

Deploy: Vercel auto-deploy dari GitHub; Cloudflare `wrangler deploy` di job terpisah yang hanya jalan pada tag `v*`.

Secret yang dibutuhkan: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`, `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_KEY_ID`, `BACKUP_S3_SECRET`.

---

## 11. Strategi uji

| Lapis | Alat | Yang diuji |
| --- | --- | --- |
| Unit | Vitest | `parseAmount`, `formatIDR`, pemetaan impor, dedup key |
| Database | Vitest + koneksi Postgres | B1–B9: setiap aturan punya satu test yang mengharapkan penolakan |
| RLS | Vitest dengan klien anon | anon tidak bisa `select` tabel mentah, tidak bisa melihat `donor_name`, tidak bisa melihat `mustahik` |
| E2E | Playwright | login, input transaksi + upload, transfer, tutup buku, publish, laporan publik ID/EN, impor 200 baris |
| Visual | snapshot halaman | laporan cetak A4 tidak terpotong |

Uji RLS adalah yang paling penting dan paling sering dilewatkan. Tanpa itu, "aman" hanya klaim.

**Status E2E 2026-11-29 (awal)**: 11 test hijau. `public.spec.ts` (6, tanpa
kredensial) dan `admin-flow.spec.ts` (5, butuh `E2E_ADMIN_EMAIL` dan
`E2E_ADMIN_PASSWORD`). Yang **belum** tercakup E2E: transfer lewat UI,
penutupan buku yang benar-benar berhasil, laporan ID/EN dicocokkan
angkanya dengan `sum()` langsung, impor 200 baris, cetak A4.

Tiga bug hanya tertangkap E2E, bukan unit test: CSP dev memblokir
hidrasi, endpoint gambar mengembalikan Blob (gambar tidak termuat), dan
rate limit login tidak pernah direset setelah login berhasil. Ketiganya
tetap di dokumentasi CHANGELOG sebagai pengingat bahwa E2E bukan
formalitas.

**Status E2E 2026-11-29 (diperbarui)**: 23 test hijau. Sejak putaran
sebelumnya, dua klaim inti kini dibuktikan mesin, bukan hanya "halaman
terbuka":

1. **Angka laporan benar** (`report-match.spec.ts`): tiga angka masuk,
   satu keluar, hitung manual dari daftar transaksi admin, tutup buku,
   lalu bandingkan dengan laporan publik. Sama persis, termasuk
   aritmetika saldo dan format di halaman.
2. **Transfer dua kaki** (`transfer.spec.ts`): kedua kaki muncul di
   daftar dengan jenis keluar/masuk dan nominal sama; `transfer_id` sama
   terverifikasi live.

Yang **masih belum** tercakup E2E: impor 200 baris sebagai uji beban,
batalkan batch impor, rotasi kunci NIK, dan CSP nonce di produksi.

---

## 12. Milestone

| # | Milestone | Definisi selesai | Estimasi |
| --- | --- | --- | --- |
| M0 | Bootstrap | `pnpm dev` jalan, halaman kosong, CI hijau | 0,5 jam |

**Status M0 pada 2026-11-28: selesai.** Bukti keluaran nyata:

| Perintah | Hasil |
| --- | --- |
| `pnpm install` | selesai, 838 paket, `nuxt prepare` lolos |
| `pnpm exec vue-tsc --build --force` | exit 0, tanpa keluaran |
| `pnpm lint` | exit 0, tanpa temuan |
| `pnpm build` | sukses, klien 719,60 kB (205,85 kB gzip), total 18,3 detik |
| `curl /` dan `curl /en` | 200 keduanya, memuat "Laporan Keuangan" dan "Financial Report" |
| `grep -r "service_role" .output/public/` | kosong |
| Token desain di CSS bundle | `--color-forest: #1e4b3c` dan `--color-paper` hadir, `tabular-nums` hadir |

Penyimpangan dari rencana awal tercatat sebagai D18 (`node_modules` di ext4) dan D19 (TypeScript 5.9.3).

**Status M1 pada 2026-11-28: skema selesai dan teruji, belum terpasang di Supabase.** Bukti keluaran nyata:

| Pemeriksaan | Hasil |
| --- | --- |
| Migrasi dijalankan pada Postgres 19 (PGlite) | 11 dari 13 diterapkan, 2 dilewati karena butuh `pgcrypto`/`pg_trgm` |
| Objek terbentuk | 9 tabel, 16 trigger, 12 fungsi di skema `private` |
| `pnpm test` | 29 lulus (11 uji uang, 18 uji database) |
| `pnpm exec vue-tsc --build --force` | exit 0 |
| `pnpm lint` | exit 0 |
| `pnpm build` | sukses, 12,2 detik |
| Uji non-vakum | trigger B2 dimatikan: tepat 2 test B2 gagal, 16 lain tetap lulus; migrasi dipulihkan dan 18/18 lulus lagi |

**Yang belum**: migrasi belum pernah dijalankan di proyek Supabase sungguhan, karena belum ada proyek dev. Dua migrasi `_supabase` (ekstensi dan index GIN) belum pernah dieksekusi sama sekali, jadi kemungkinan gagal di sana belum terukur.

Sisa milestone:

| # | Milestone | Definisi selesai | Estimasi |
| --- | --- | --- | --- |
| M1 | Skema 01–17 | migrasi terpasang di Supabase dev, uji B1–B9 lulus di sana | sisa: 0,5 jam setelah proyek dev ada |
| M2 | Auth + admin shell | login jalan, guard menolak anon, layout admin | 1,5 jam |

**Status M2 pada 2026-11-28: kode selesai dan guard terverifikasi, login end-to-end belum.** Guard terbukti di server dev dan `nuxt preview`: 401 tanpa cookie, 403 origin salah, 400 zod, halaman publik tetap 200. Login sungguhan menunggu proyek Supabase dan akun admin; tanpa itu, `getUser` dan pembacaan profil belum pernah dijalankan.

**Status M3 (bagian 1) pada 2026-11-28: CRUD transaksi dan transfer selesai di kode, belum pernah menyentuh Supabase.** 82 test hijau termasuk 18 uji skema zod. Yang terbukti: validasi form, konversi nominal, dan guard API. Yang belum: tulis baca sungguhan ke database, upload bukti, dan editor blur (butuh Supabase Storage).

**Status M3 (bagian 2) pada 2026-11-29: lampiran + blur selesai dan terverifikasi end-to-end di Supabase dev.** Unggah (magic bytes, 5 MB, 3 per transaksi), editor blur canvas, redaction_status, cron maintenance, thumbnail publik. Alur unggah-blur-terbit dijalankan di browser sungguhan: lampiran pending tidak terbit, setelah diblur dan transaksi diterbitkan, thumbnail tampil di `/transaksi`. RLS anon diuji live dan lewat test otomatis (128/128 hijau).

**Status M1 (diperbarui 2026-11-29): migrasi 01–19 terpasang di Supabase dev** (`supabase db push`), termasuk dua tambahan: pembatasan RPC close/publish (D25) dan bucket `receipts`. Migrasi 02, 12, 19, dan 20 bersifat hanya-Supabase dan dilewati harness PGlite (`_supabase.sql` dan `_storage.sql`).

**Status M2 (diperbarui 2026-11-29): login end-to-end jalan.** Akun admin dev `bendahara@local.test` berhasil masuk, guard menerima sesi, semua halaman admin terbaca. Catatan: `NUXT_PUBLIC_SITE_URL` di `.env` lokal harus sama dengan port dev supaya pemeriksaan origin guard lolos.

| M3 | CRUD transaksi + upload | input, edit, transfer, lampiran + blur | 3 jam |
| M4 | Tutup buku + publik | snapshot, publish, laporan ID/EN, cetak | 3 jam |
| M5 | Mustahik + impor/ekspor | P1 selesai | 4 jam |
| M6 | Hardening | uji RLS lengkap, CSP, runbook, backup teruji | 2 jam |

Total P0 (M0–M4) sekitar 11 jam berurutan. Perkiraan, bukan janji.

**Status M5 (bagian 1) pada 2026-11-29: mustahik + penyaluran zakat selesai dan terverifikasi end-to-end.** Yang terbukti: tambah mustahik dengan NIK terenkripsi (82 byte biner di database, bukan teks), NIK tampil tertutup (empat digit terakhir), penyaluran membuat transaksi `expense` otomatis di dana zakat, penyaluran tampil di laporan publik hanya setelah periode terbit dan tanpa nama mustahik. 16/16 E2E hijau (termasuk 5 test zakat), 131/131 unit test hijau, anon ditolak di tabel dan RPC (live). **Status P1 selesai pada 2026-11-29**: zakat (mustahik + penyaluran), impor CSV dan Google Sheets, ekspor XLSX, halaman galeri, cetak A4. Yang **belum**: impor berkas XLSX (format XLSX sebagai sumber, bukan tujuan), batalkan batch impor lewat UI, impor 200 baris sebagai uji beban.

---

## 13. Definition of done per PR

1. `pnpm exec vue-tsc --build --noEmit` bersih. Pakai `--build`, sama
   dengan CI: `--noEmit` saja memeriksa set yang berbeda dan sudah
   sekali meloloskan error nyata (DECISIONS D33).
2. `pnpm lint` bersih.
3. `pnpm vitest run` hijau, termasuk uji database bila migrasi berubah.
4. Build sukses untuk Vercel **dan** `DEPLOY_TARGET=cloudflare pnpm build`.
5. Tidak ada kunci rahasia di bundle client: `grep -r "service_role" .output/public/` kosong.
6. Perubahan skema disertai migrasi baru, bukan edit migrasi lama.
7. Perubahan cakupan dicatat di DECISIONS.md.

---

## 14. Risiko teknis dan mitigasi

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Tanpa Docker, uji DB menyentuh proyek remote | uji bisa merusak data | proyek dev terpisah, atau pasang Docker sebelum M1 |
| `@nuxtjs/i18n` 10 atau `@nuxt/ui` 4 tidak kompatibel Nuxt 4.7 | bootstrap gagal | verifikasi di M0, turunkan satu mayor bila perlu |
| View publik membaca data sensitif karena salah join | kebocoran | uji RLS otomatis + review `security-reviewer` pada setiap view baru |
| Laporan terbit berbeda dari hitungan manual | kehilangan kepercayaan | uji E2E membandingkan angka halaman dengan `sum()` langsung |
| Lampiran `pending` ikut terbit | PII bocor | B7 di database + cron penanda |
| Kompresi browser tidak konsisten antar perangkat | kualitas bukti jelek | uji pada Android Chrome dan iOS Safari, simpan `width`/`height` |
