---
name: keuangan-masjid
---

# Design System: Keuangan Masjid

Sistem warna diturunkan dari bahan bangunan masjid di Indonesia: plester kapur, kayu jati, kuningan, dan hijau dedaunan. Bukan palet SaaS.

## Colors

| Token | Value | Use |
| --- | --- | --- |
| `--paper` | `#FAF7F2` | latar halaman utama, warna plester |
| `--surface` | `#FFFFFF` | kartu, tabel, panel admin |
| `--ink` | `#1A1815` | teks utama, angka besar |
| `--ink-muted` | `#5C574E` | label, keterangan, teks sekunder |
| `--forest` | `#1E4B3C` | aksi utama, tautan, garis grafik utama |
| `--forest-strong` | `#14352A` | hover dan aktif dari `--forest` |
| `--brass` | `#8A6220` | aksen, penanda status terbit, garis grafik sekunder |
| `--clay` | `#8C3A2B` | galat, pengeluaran, selisih kas |
| `--sage` | `#6E8B7B` | garis grafik ketiga, latar lembut |
| `--stone` | `#7A7267` | teks nonaktif, metadata |
| `--line` | `#D9D3C7` | garis tabel, pemisah, border input |
| `--line-strong` | `#B9B1A2` | border input saat fokus, garis tabel header |
| `--nav-surface` | `rgba(255,255,255,0.92)` | latar navigasi bawah melayang, dengan blur |
| `--nav-surface-solid` | `#FFFFFF` | fallback navigasi bila blur tidak didukung atau transparansi dikurangi |

Rasio kontras terukur terhadap `--paper` `#FAF7F2`:

| Pasangan | Rasio | Ambang | Status |
| --- | --- | --- | --- |
| `--ink` | 16,58:1 | 4,5:1 | lolos AAA |
| `--ink-muted` | 6,71:1 | 4,5:1 | lolos AA |
| `--forest` | 9,24:1 | 4,5:1 | lolos AAA |
| `--brass` | 5,11:1 | 4,5:1 | lolos AA |
| `--clay` | 7,13:1 | 4,5:1 | lolos AAA |
| putih pada `--forest` | 9,87:1 | 4,5:1 | lolos AAA |
| putih pada `--brass` | 5,46:1 | 4,5:1 | lolos AA |
| putih pada `--clay` | 7,62:1 | 4,5:1 | lolos AAA |

Garis grafik (ambang 3:1 untuk elemen grafis): `--forest` 9,24; `--clay` 7,13; `--brass` 5,11; `--sage` 3,48. Keempatnya aman untuk seri data.

`--line` 1,39:1 sengaja rendah karena hanya dekoratif. **Jangan** dipakai sebagai satu-satunya penanda state atau batas kontrol yang perlu terlihat.

## Fonts

| Token | Value | Use |
| --- | --- | --- |
| `--font-sans` | `"Public Sans", "Inter", system-ui, -apple-system, "Segoe UI", sans-serif` | UI, tabel, formulir, label |
| `--font-serif` | `"Source Serif 4", "Newsreader", Georgia, "Times New Roman", serif` | judul laporan, saldo besar, nama masjid |
| `--font-mono` | `"IBM Plex Mono", ui-monospace, "SFMono-Regular", monospace` | hash tanda tangan, nomor referensi |

Aturan:

1. Angka uang selalu `font-variant-numeric: tabular-nums`, termasuk di tabel, kartu saldo, dan grafik.
2. Serif hanya untuk judul dan angka besar. Tidak untuk paragraf, label, atau tabel.
3. Tidak ada font display dekoratif. Tidak ada pasangan font lebih dari dua keluarga.
4. Ukuran minimum teks: 14px untuk UI, 16px untuk isi bacaan, 12px hanya untuk metadata yang tidak wajib dibaca.

**Belum diverifikasi**: apakah Public Sans menyediakan `tnum`. Bila tidak, ganti ke IBM Plex Sans yang diketahui menyediakannya. Verifikasi di M0 dengan membandingkan lebar digit pada tabel saldo.

## Spacing

Skala 4px. Tidak ada nilai di luar tabel ini.

| Token | Value | Use |
| --- | --- | --- |
| `--space-1` | `4px` | jarak ikon ke label |
| `--space-2` | `8px` | dalam satu baris tabel |
| `--space-3` | `12px` | padding input |
| `--space-4` | `16px` | padding kartu seluler, gutter seluler |
| `--space-5` | `24px` | gutter desktop, padding kartu |
| `--space-6` | `32px` | jarak antarblok |
| `--space-7` | `48px` | jarak antarseksi |
| `--space-8` | `64px` | jarak sebelum judul besar |

## Radii

| Token | Value | Use |
| --- | --- | --- |
| `--radius-sm` | `2px` | sel tabel, badge, input |
| `--radius-md` | `4px` | kartu, tombol, panel |
| `--radius-lg` | `16px` | **hanya** navigasi bawah melayang |
| `--radius-full` | `999px` | hanya avatar dan titik status |

Satu radius besar di semua elemen dilarang. Kartu memakai `4px`, bukan `16px`. `--radius-lg` adalah pengecualian tunggal dan hanya sah untuk navigasi bawah melayang; memakainya pada kartu atau tombol adalah pelanggaran.

## Usage

1. **Satu aksen.** `--forest` adalah warna aksi. `--brass` hanya penanda status terbit dan garis grafik, bukan tombol utama.
2. **Merah untuk uang keluar.** `--clay` khusus pengeluaran, galat, dan selisih kas. Jangan dipakai sebagai dekorasi.
3. **Tidak ada gradien.** Latar memakai warna solid. Gradien hanya diizinkan pada grafik area bila benar-benar mewakili data.
4. **Bayangan minimal.** Maksimum satu bayangan dengan offset, misalnya `0 1px 2px rgba(26,24,21,0.06)`. Tidak ada halo berwarna tanpa offset. Pengecualian tunggal: navigasi bawah melayang boleh memakai dua bayangan berlapis (satu rapat, satu lebar) untuk memisahkannya dari konten yang bergulir di belakangnya.
5. **Garis lebih dulu, kotak belakangan.** Pemisah tabel dan seksi memakai `--line`, bukan kartu bertumpuk.
6. **Angka adalah tokoh utama.** Ukuran dan bobot terbesar di halaman laporan diberikan pada saldo, bukan pada judul.
7. **Transparansi hanya untuk navigasi.** `--nav-surface` dengan blur dipakai satu kali saja: navigasi bawah melayang. Tidak untuk kartu, panel, header, dialog, atau apa pun.

### Navigasi bawah melayang

Satu-satunya elemen yang boleh memakai `backdrop-filter` dan `--radius-lg`.

| Properti | Nilai |
| --- | --- |
| `border-radius` | `--radius-lg` (16px) |
| `background` | `--nav-surface` |
| `backdrop-filter` | `blur(12px) saturate(140%)` |
| `border` | `1px solid var(--line)` |
| `box-shadow` | `0 1px 2px rgba(26,24,21,0.06), 0 8px 24px rgba(26,24,21,0.10)` |
| Posisi | `position: fixed`, `left: 16px`, `right: 16px`, `bottom: calc(12px + env(safe-area-inset-bottom))` |
| Tinggi | 56px isi, target sentuh tiap item minimal 44px |

Batas yang mengikat:

1. `backdrop-filter` hanya sah pada elemen ini. Pemakaian lain adalah pelanggaran yang harus dihapus.
2. `--nav-surface` 92% putih menghasilkan kontras terukur terendah 6,30:1 untuk teks sekunder di atas foto gelap. Turunkan opasitas di bawah 0,88 berarti kontras harus dihitung ulang, bukan diasumsikan.
3. Wajib ada fallback `@supports not (backdrop-filter: blur(1px))` yang memakai `--nav-surface-solid`.
4. Wajib ada `@media (prefers-reduced-transparency: reduce)` yang juga memakai `--nav-surface-solid`. **Catatan**: `prefers-reduced-transparency` belum Baseline menurut MDN, jadi ini peningkatan bertahap, bukan pengganti fallback poin 3.
5. Ancestor dengan `opacity < 1`, `filter`, `mask`, `clip-path`, atau `will-change` pada properti itu akan memotong area blur. Navigasi harus berada di luar ancestor tersebut.
