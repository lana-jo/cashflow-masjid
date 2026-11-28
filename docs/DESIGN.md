# Panduan Desain

Aturan visual yang mengikat implementasi UI. Setiap pelanggaran adalah temuan, bukan selera.
Versi: 0.1 · 2026-11-28
Sistem token: [design-system/keuangan-masjid.md](../design-system/keuangan-masjid.md)

---

## 1. Karakter yang dituju

Situs ini dibaca oleh jamaah yang ingin tahu ke mana uangnya pergi. Nada yang tepat: **papan pengumuman masjid yang diketik rapi**, bukan dashboard startup.

Tiga kata pegangan: **terbaca, terpercaya, tenang**.

Yang membedakan dari template: nomor rekening dan angka saldo tampil seperti dicetak di kertas, tabel memakai garis tipis bukan kartu bertumpuk, dan tidak ada tombol yang bersaing untuk diklik. Satu aksi utama per halaman.

---

## 2. Daftar terlarang

### 2.1 Warna

| Dilarang | Alasan |
| --- | --- |
| Ungu, violet, indigo, magenta | Penanda template AI paling jelas; juga tidak berhubungan dengan masjid |
| Gradien dua warna sebagai latar hero | Tidak membawa informasi, hanya dekorasi |
| Neon, warna dengan saturasi di atas 85% | Menyilaukan pada layar HP di terang, buruk untuk teks panjang |
| Hijau jenuh `#00A86B` dan sejenisnya | Terbaca sebagai tombol beli, bukan lembaga |
| Lebih dari satu warna aksen | Aksi utama harus tunggal |
| Teks abu-abu di atas permukaan berwarna | Gunakan turunan dari warna permukaan itu |
| Gradien pada tombol | Terlihat seperti iklan, dan mengaburkan state |

Yang dipakai: plester hangat, hijau tua, kuningan, tanah liat. Semua rasio kontrasnya terukur dan tercatat di sistem token.

### 2.2 Tipografi

| Dilarang | Alasan |
| --- | --- |
| Lebih dari dua keluarga font | Beban muat dan tidak ada gunanya |
| Font display dekoratif atau script | Sulit dibaca, terasa undangan pernikahan |
| Semua teks rata tengah | Mematikan hierarki dan sulit dipindai |
| Huruf kapital semua pada paragraf | Melambatkan membaca hingga 20 persen |
| `letter-spacing` negatif pada teks kecil | Merusak keterbacaan |
| Teks di bawah 12px | Jamaah banyak yang berusia lanjut |

### 2.3 Tata letak

| Dilarang | Alasan |
| --- | --- |
| Grid tiga kolom berisi ikon dalam lingkaran | Pola paling generik di web; tidak menjelaskan apa pun |
| Kartu di dalam kartu | Menambah garis tanpa menambah makna |
| Satu radius besar di semua elemen | Membuat semuanya terlihat seperti template |
| Semua seksi berbentuk kartu mengapung | Memecah bacaan yang seharusnya satu alur |
| Hero setinggi satu layar penuh dengan teks di tengah | Menunda informasi yang dicari pembaca |
| Efek kaca buram (`backdrop-filter`) di luar navigasi bawah melayang | Tidak ada kebutuhan, memberatkan render. Satu pengecualian: §4.6 |
| Bayangan bertumpuk lebih dari satu lapis | Dekorasi tanpa fungsi |

### 2.4 Konten

| Dilarang | Alasan |
| --- | --- |
| Angka karangan, testimoni fiktif, logo klien palsu | Melanggar kepercayaan; ini situs keuangan |
| "Trusted by 10.000+ jamaah" tanpa sumber | Tidak dapat diverifikasi |
| Hitungan angka yang beranimasi naik | Mengalihkan perhatian dari nilai sebenarnya |
| Tombol "Get Started", "Learn More", "Submit" | Tidak menyebut hasil aksi |
| "Something went wrong", "Oops", "Please try again later" | Tidak memberi tahu apa yang terjadi atau harus dilakukan |
| "No data available" | Tidak menyebut filter yang kosong dan tidak menawarkan langkah berikutnya |
| Emoji sebagai ikon | Tidak konsisten antarperangkat dan tidak profesional |
| Lorem ipsum, teks contoh tanpa label | Menyamar sebagai data nyata |

### 2.5 Gerak

| Dilarang | Alasan |
| --- | --- |
| `transition: all` | Menyebabkan animasi properti yang tidak dimaksudkan |
| Animasi pada `width`, `height`, `top`, `left` | Memicu layout ulang setiap frame |
| Parallax, scroll-hijack, animasi masuk beruntun | Mengganggu, dan siapa pun yang menghormati `prefers-reduced-motion` harus mendapat versi statis |
| Durasi di atas 300ms untuk umpan balik UI | Terasa lambat |

Yang diizinkan: transisi `transform` dan `opacity` maksimum 200ms, skeleton yang bentuknya sama dengan konten akhir, dan `prefers-reduced-motion` yang dimatikan total.

---

## 3. Aturan positif per komponen

### 3.1 Tombol

1. Label menyebut hasil: "Simpan transaksi", "Tutup buku November", "Unduh laporan", bukan "Submit" atau "OK".
2. Satu tombol utama per layar. Sisanya sekunder bergaris atau tautan.
3. Tinggi minimum 44px untuk area sentuh; 40px bila hanya desktop.
4. State harus terlihat berbeda: default, hover, aktif, fokus, nonaktif, memuat.
5. Saat memuat, label tetap ada, ditambah indikator. Tidak mengganti seluruh tombol dengan spinner.
6. Ikon tidak pernah sendirian untuk aksi penting. Ikon didampingi label.

### 3.2 Tabel angka

Tabel adalah komponen terpenting di aplikasi ini.

1. `font-variant-numeric: tabular-nums` wajib, supaya digit rata kolom.
2. Nominal rata kanan, label rata kiri, tanggal rata kiri.
3. Tidak ada garis vertikal. Hanya garis horizontal tipis di bawah header dan antarbaris.
4. Header tabel memakai `<th scope="col">`, tabel memakai `<caption>`.
5. Baris pengeluaran memakai `--clay` pada nominalnya; pemasukan memakai `--ink`. Bukan latar berwarna.
6. Angka negatif memakai tanda minus tipografis (−), bukan hyphen.
7. Untuk layar di bawah 640px, tabel berubah menjadi daftar berlabel, bukan digeser horizontal tanpa penanda.

### 3.3 Kartu saldo

1. Angka saldo memakai serif besar, 32 sampai 40px, dengan `tabular-nums`.
2. Label di atas angka, kecil dan `--ink-muted`, bukan di bawah.
3. Tanpa ikon dekoratif. Bila perlu penanda dana, gunakan garis aksen 2px di kiri dengan warna sesuai dana.
4. Tanpa gradien latar. Putih di atas plester.

### 3.4 Grafik

1. Hanya tiga jenis: garis tren, batang komposisi, dan area kumulatif. Tidak ada donut tiga dimensi.
2. Warna seri dari token yang sudah lolos ambang 3:1: `--forest`, `--clay`, `--brass`, `--sage`.
3. Sumbu Y tidak dimulai dari nol hanya bila selisihnya ekstrem, dan itu harus dinyatakan dengan label "skala tidak dari nol".
4. Setiap grafik wajib punya tabel alternatif atau ringkasan teks untuk pembaca layar.
5. Tanpa animasi saat halaman dimuat.

### 3.5 Formulir

1. Label selalu terlihat di atas input, bukan placeholder yang menghilang.
2. Galat ditampilkan di bawah field terkait, dengan teks yang menyebut cara memperbaiki.
3. Input nominal menampilkan format ribuan saat diketik, dan hasil parse di bawahnya ("Rp 50.000").
4. Wajib menandai field opsional, bukan field wajib, bila mayoritas opsional.
5. Fokus terlihat jelas: outline 2px `--forest` dengan offset 2px.

### 3.6 Keadaan kosong

Struktur wajib: apa yang kosong, mengapa, dan satu aksi.

Contoh untuk daftar transaksi bulan berjalan:

> Belum ada transaksi pada November 2026.
> Mulai dengan mencatat infaq Jumat pertama, atau impor dari catatan bendahara.

Tombol: "Catat transaksi" dan "Impor CSV".

Dilarang: "No data available", "Belum ada data", gambar ilustrasi kosong tanpa aksi.

### 3.7 Keadaan galat

Struktur wajib: apa yang terjadi, status data pengguna, langkah berikutnya.

Contoh:

> Laporan November gagal dimuat karena koneksi ke database terputus.
> Tidak ada data yang berubah. Coba muat ulang; bila tetap gagal, periksa status Supabase.

Tombol: "Muat ulang".

Dilarang: "Something went wrong", kode galat mentah tanpa penjelasan, atau menyalahkan pengguna.

---

## 4. Mobile first

### 4.0 Mengapa, bukan slogan

Alasannya bukan tren. Dua pengguna utama aplikasi ini memakai HP:

| Pengguna | Perangkat | Yang dikerjakan |
| --- | --- | --- |
| Bendahara | HP Android kelas menengah, sering di dalam masjid | mencatat transaksi sambil menghitung uang kotak amal |
| Jamaah | HP, kadang 3G | membaca laporan bulanan setelah salat |

Desktop adalah kasus kedua: impor CSV besar, ekspor, tutup buku. Artinya **tata letak yang lahir dari HP adalah tata letak utama**, dan desktop adalah perluasan. Bukan sebaliknya.

Konsekuensi yang sering dilupakan: bendahara memegang HP dengan satu tangan sambil memegang uang. Tombol harus besar, form harus pendek, dan tidak ada apa pun yang memaksa zoom.

### 4.1 Breakpoint

Pakai default Tailwind 4. Jangan mengarang breakpoint baru.

| Prefix | Lebar minimum | Sasaran |
| --- | --- | --- |
| tanpa prefix | 0 | HP, tata letak dasar |
| `sm` | 640px | HP lanskap, tablet kecil |
| `md` | 768px | tablet |
| `lg` | 1024px | laptop |
| `xl` | 1280px | desktop lebar |

Aturan penulisan:

1. Gaya dasar tanpa prefix = HP. `sm:` ke atas menyesuaikan.
2. **Dilarang** membangun dari desktop lalu menambal dengan `max-md:` atau `max-sm:`. Itu desktop-first dengan nama lain, dan menghasilkan CSS yang lebih besar serta state yang mudah bentrok.
3. Jangan menambah `--breakpoint-*` kustom tanpa alasan tertulis. Satu pengecualian yang sah: `xs` di 480px bila terbukti ada kasus yang tidak terpecahkan, dan itu dicatat di sini.
4. Untuk komponen yang muncul di kolom sempit dan lebar sekaligus (kartu saldo di grid), pakai **container query** (`@container`), bukan breakpoint viewport. Komponen tidak boleh bergantung pada lebar layar bila yang menentukan sebenarnya lebar induknya.

### 4.2 Uji pada lebar nyata, bukan hanya 390px

| Lebar | Perangkat wakil | Yang diperiksa |
| --- | --- | --- |
| 320px | Android kecil, iPhone SE lama | tidak ada yang terpotong; ini batas bawah yang wajib lulus |
| 390px | iPhone 14/15 | kasus utama |
| 414px | Android besar | |
| 768px | tablet | tabel sudah boleh muncul |
| 1024px | laptop | navbar publik muncul; sidebar admin sudah sejak 768px |
| 1440px | desktop | lebar isi dibatasi, jangan melebar penuh |

`320px` bukan formalitas. Bila tabel saldo atau form transaksi pecah di 320px, itu bug, bukan keterbatasan perangkat.

### 4.3 Tabel menjadi daftar berlabel

Ini transformasi paling penting, karena tabel adalah komponen inti.

Di bawah 640px, tabel **tidak** digeser horizontal. Setiap baris menjadi blok berlabel:

```text
12 Nov 2026 · Infaq Jumat                    (tanggal + kategori, kecil)
Rp 1.250.000                                 (nominal, serif besar)
Transfer BCA · donatur diblur                (metode + keterangan, kecil)
```

Aturan:

1. Nominal tetap elemen paling menonjol. Di HP, nominal adalah alasan baris itu ada.
2. Label kolom tidak diulang jika sudah jelas dari konteks. Jangan "Nominal: Rp 1.250.000" bila hanya ada satu angka.
3. Gulir horizontal pada tabel dilarang. Bila sebuah tabel tidak bisa dipadatkan, pecah menjadi dua daftar.
4. Di 768px ke atas, tabel asli dengan `<table>` dipakai kembali.

Alternatif yang ditolak: `overflow-x: auto` dengan bayangan tepi. Pengguna tidak tahu ada kolom tersembunyi, dan pembaca layar tidak mendapat manfaat.

### 4.4 Area sentuh

1. Tinggi minimum 44px untuk setiap kontrol yang disentuh. Tautan di dalam paragraf dikecualikan.
2. Jarak minimum 8px antara dua target yang bersebelahan, supaya tidak salah tekan.
3. Tombol aksi utama di form lengket di bawah layar saat menggulir, dengan latar `--surface` dan garis atas `--line`. Jangan biarkan pengguna menggulir ke bawah untuk menemukan tombol simpan.
4. Ikon saja tidak cukup di HP. Ikon selalu berpasangan dengan label, kecuali tombol kembali di header.
5. Tidak ada elemen yang hanya bisa dipicu hover. Hover tidak ada di layar sentuh.

### 4.5 Formulir di HP

1. Font input minimum 16px. Di bawah itu, Safari iOS memperbesar halaman saat fokus dan pengguna kehilangan konteks.
2. Input nominal memakai `inputmode="numeric"` dan `autocomplete="off"`. Jangan `type="number"`, karena tombol spinner dan perilaku scroll yang tidak konsisten.
3. Input tanggal memakai `<input type="date">`, bukan tiga dropdown.
4. Satu kolom. Tidak ada form dua kolom di bawah 640px, termasuk pasangan nominal dan tanggal.
5. Keyboard tidak boleh menutupi field yang sedang diisi. Pakai `scroll-margin-bottom` pada field, bukan menunggu pengguna menggulir manual.
6. Tombol "Simpan dan tambah lagi" dan "Simpan" berbagi satu baris, dengan yang utama lebih lebar.
7. Pesan galat muncul tepat di bawah field dan tidak menggeser posisi tombol simpan.

### 4.6 Navigasi bawah melayang

Navigasi bawah **melayang**: bukan bar yang menempel penuh di tepi bawah, melainkan pil mengapung dengan jarak 16px dari kiri, 16px dari kanan, dan 12px dari bawah plus `safe-area-inset-bottom`. Detail properti di [design-system/keuangan-masjid.md](../design-system/keuangan-masjid.md) bagian Navigasi bawah melayang.

Struktur:

1. Maksimum 4 tujuan utama per pil. Di 320px tiap item hanya dapat 64px dan label terpanjang yang muat pada 11px sekitar 60px, jadi tujuan kelima masuk panel "Lainnya" di dalam pil, bukan hamburger tersembunyi untuk semua.
2. Tiap item memakai label teks ditambah ikon. Ikon saja tidak cukup; label harus selalu terlihat.
3. Satu item aktif ditandai dengan latar `--forest` 12% dan teks `--forest`. Bukan hanya warna ikon, karena itu melanggar aturan "status tidak boleh hanya warna".
4. Tinggi nav 56px, tiap target sentuh minimal 44px.
5. Konten halaman diberi padding bawah sebesar tinggi nav ditambah jaraknya, supaya item terakhir tidak pernah tersembunyi di belakang nav.

Perilaku:

1. **Nav hanya tampil saat pengguna diam.** Selama menggulir, ke arah mana pun, nav selalu tersembunyi. Setelah pengguna berhenti sekitar 600ms, nav muncul kembali. Aturan ini tunggal: tidak ada pengecualian "naik selalu tampil" atau "di dasar selalu tampil", karena itu dua model berbeda yang membuat perilaku tidak bisa ditebak. Sumber kebenaran hanya satu: apakah pengguna sedang menggulir atau sedang diam.
2. Timer idle 600ms. Diperbarui setiap event scroll. Di atas 1000ms nav terasa lambat muncul, di bawah 300ms nav muncul di tengah guliran. Uji dengan jari, bukan hanya scrollTo.
3. Saat field input difokuskan (keyboard HP terbuka), nav sembunyi dan timer dihentikan supaya tidak muncul di atas field yang sedang ditik. Setelah fokus lepas, nav muncul kembali setelah idle. Pendekatan berbasis `focusin`/`focusout` lebih stabil daripada menebak tinggi keyboard lewat `visualViewport`. Tetap uji di M3, jangan diasumsikan.
4. Nav tidak boleh menutupi tombol simpan yang lengket. Keduanya tidak boleh menempati area bawah yang sama; form panjang menyembunyikan nav saat menggulir.
5. Di 1024px ke atas, navigasi publik berpindah ke navbar atas, statis, tanpa blur. Admin memakai sidebar kiri statis dari 768px ke atas (tablet sampai desktop), tanpa blur dan tanpa radius khusus; di bawah 768px admin memakai nav bawah melayang yang sama dengan publik. Struktur menu sama di semua bentuk, bukan menu berbeda.
6. Di bawah 768px, admin dan publik sama-sama memakai kepala ringkas; perbedaan hanya pada isi (admin punya menu kontekstual, publik memakai nav bawah melayang). Nav bawah melayang hanya di sisi publik: form panjang admin butuh tombol simpan lengkat, bukan pil nav.

Pengecualian yang sah:

- `backdrop-filter` dan `--radius-lg` hanya boleh dipakai di sini. Pemakaian pada elemen lain adalah pelanggaran.
- Bila `backdrop-filter` tidak didukung atau pengguna mengaktifkan "kurangi transparansi", nav memakai latar solid `#FFFFFF`. Fallback wajib, bukan opsional.

Dilarang:

| Dilarang | Alasan |
| --- | --- |
| Nav menutupi konten atau tombol simpan | Menghalangi aksi yang dicari |
| Transparansi di bawah 0,88 tanpa hitung ulang kontras | Teks bisa gagal kontras di atas foto gelap |
| Blur tanpa fallback solid | Nav jadi tidak terbaca di browser lama |
| Nav di dalam ancestor yang memakai `filter`, `opacity`, `mask`, atau `will-change` | Memotong area blur, efeknya rusak |
| Lebih dari 5 tujuan | Melebihi lebar pil pada 320px |
| Nav ikon tanpa label | Tidak jelas bagi pengguna baru |
| Nav menutupi keyboard atau field input | Menghalangi pengetikan |

### 4.7 Halaman laporan di HP

Ini halaman yang paling banyak dibaca jamaah.

1. Saldo akhir tampil di layar pertama, tanpa perlu menggulir.
2. Tabel pemasukan dan pengeluaran memakai pola §4.3.
3. Grafik tren tetap terbaca di 320px: maksimum 6 label sumbu X, sisanya disembunyikan, bukan diputar 45 derajat.
4. Tombol "Unduh PDF" dan "Cetak" tetap tersedia, tetapi bukan aksi utama di HP. Aksi utama adalah membaca.
5. Tinggi halaman dijaga wajar. Laporan 12 bulan tidak dimuat sekaligus; gunakan pemilih bulan.

### 4.8 Performa di jaringan lambat

1. Target: halaman laporan terasa selesai dimuat di bawah 3 detik pada 3G lambat. Ini target, belum diukur pada aplikasi ini.
2. Thumbnail bukti memakai `loading="lazy"` dan `decoding="async"`, dengan `width` dan `height` eksplisit supaya tata letak tidak melompat.
3. Jangan memuat pustaka grafik berat. Grafik dibuat dengan SVG atau CSS.
4. Font memakai `font-display: swap`. Teks harus terbaca sebelum font selesai dimuat.
5. Tidak ada skeleton yang lebih tinggi dari konten akhirnya.

### 4.9 Yang dilarang di mobile

| Dilarang | Alasan |
| --- | --- |
| `user-scalable=no` atau `maximum-scale=1` | Menghilangkan hak zoom, gagal aksesibilitas |
| Tabel dengan gulir horizontal | Kolom tersembunyi tidak diketahui pengguna |
| Hover sebagai satu-satunya pemicu | Tidak ada di layar sentuh |
| Menu tersembunyi untuk 3 tujuan utama | Menambah satu ketukan tanpa manfaat |
| Modal yang memenuhi layar untuk form singkat | Kehilangan konteks; pakai halaman penuh |
| Tombol simpan di luar layar saat menggulir | Pengguna bingung apakah sudah tersimpan |
| Font input di bawah 16px | Memicu zoom otomatis iOS |
| Elemen menempel tepi kurang dari 16px | Sulit ditekan, terasa sesak |
| Notifikasi yang menutupi navigasi bawah | Menghalangi jalan keluar |

---

## 5. Hierarki halaman laporan publik

Urutan kepentingan visual, dari terkuat ke terlemah:

1. Saldo akhir dana (serif besar, paling kontras)
2. Periode laporan (judul, sedang)
3. Tabel pemasukan dan pengeluaran
4. Catatan dan tanda tangan
5. Navigasi dan footer

Bila judul laporan lebih menonjol daripada angkanya, hierarki salah. Pembaca datang untuk angka.

---

## 6. Aturan aksesibilitas yang tidak bisa ditawar

1. Kontras teks minimum 4,5:1; teks besar 3:1. Semua pasangan yang dipakai sudah tercatat di sistem token.
2. Fokus keyboard terlihat di setiap elemen interaktif. Tidak ada `outline: none` tanpa pengganti.
3. Urutan tab mengikuti urutan visual.
4. Ikon dekoratif memakai `aria-hidden="true"`; ikon yang bermakna punya label teks.
5. Status tidak boleh dibedakan hanya dengan warna. Pemasukan dan pengeluaran juga dibedakan tanda dan posisi.
6. Tabel memakai struktur semantik, bukan div.
7. `lang` diset benar per locale (`id` atau `en`).
8. Halaman bisa diperbesar sampai 200% tanpa kehilangan konten.
9. `prefers-reduced-motion: reduce` mematikan semua animasi non-esensial.

---

## 7. Aset visual

1. **Logo masjid**: dari admin (Pengaturan), bukan gambar bawaan. Bila kosong, tampilkan nama masjid dalam serif, bukan ikon placeholder.
2. **Ikon**: satu set monoline, stroke 1,5px, ukuran 20px, warna `currentColor`. Tidak mencampur dua set.
3. **Foto kegiatan**: dari unggahan admin, rasio tetap 4:3 atau 1:1 dengan `object-fit: cover`. Tanpa bingkai dekoratif.
4. **Ilustrasi**: tidak ada ilustrasi vektor buatan sendiri untuk mengisi ruang kosong. Ruang kosong dibiarkan kosong atau diisi informasi berguna.
5. **Tidak ada stok foto orang berdoa** yang tidak berasal dari masjid itu sendiri.

---

## 8. Pemeriksaan sebelum rilis UI

Jalankan berurutan. Ini bukan daftar saran.

1. Buka halaman pada 320px, 390px, 768px, dan 1440px. Tidak ada gulir horizontal, tidak ada teks menempel tepi kurang dari 16px (seluler) atau 24px (desktop). 320px adalah batas bawah wajib, bukan formalitas.
2. Setiap tombol: baca labelnya tanpa konteks. Apakah jelas hasilnya? Bila tidak, ganti.
3. Matikan warna: apakah hierarki masih terbaca? Bila tidak, bobot dan ukuran yang salah.
4. Tab melalui seluruh halaman dengan keyboard saja. Fokus harus selalu terlihat.
5. Di lebar HP: setiap target sentuh punya tinggi minimum 44px, dan tidak ada kontrol yang hanya bisa dipicu hover.
6. Di lebar HP: tabel transaksi berubah menjadi daftar berlabel, bukan digeser horizontal. Nominal tetap elemen paling menonjol.
7. Cari `grep -rn "transition: all"`. Harus nol.
8. Cari `grep -rniE "linear-gradient|radial-gradient"`. Setiap hasil harus punya alasan tertulis atau dihapus.
9. Cari `grep -rnE "border-radius: *([1-9][0-9]|[0-9]{3,})px"`. Nilai di atas 8px hanya sah untuk `--radius-full` (avatar, titik status) dan `--radius-lg` (navigasi bawah melayang).
10. Cari nama warna terlarang di kode: `grep -rniE "purple|violet|indigo|magenta"`. Harus nol.
11. Cari `grep -rn "user-scalable=no"` dan `grep -rn "maximum-scale=1"`. Harus nol. Zoom adalah hak pengguna.
12. Cari `grep -rn "backdrop-filter"`. Hanya boleh ada di satu komponen: navigasi bawah melayang. Pemakaian lain harus dihapus.
13. Jalankan `design-lint.mjs` terhadap sistem token. Perlu diketahui: linter hanya memeriksa warna, font, dan spacing. Ia **tidak** memeriksa radius, gradien, `transition: all`, atau `backdrop-filter`, jadi poin 7 sampai 12 wajib dijalankan terpisah.
14. Baca semua keadaan kosong dan galat. Setiap satu harus menyebut sebab dan langkah berikutnya.
15. Periksa bahwa tidak ada angka, testimoni, atau badge tanpa sumber data nyata.
16. Di lebar HP: nav bawah tidak menutupi konten, tidak menutupi field saat keyboard terbuka, dan punya fallback solid bila blur tidak didukung.

---

## 9. Batas yang perlu diketahui

1. Panduan ini mengatur tampilan, bukan isi laporan. Format laporan mengikuti [SPEC.md](./SPEC.md) §4.
2. Rasio kontras dihitung dengan rumus WCAG 2.1 terhadap `--paper`. Bila latar berbeda, hitung ulang; jangan diasumsikan.
3. Tema gelap belum dirancang. Bila dibutuhkan, token harus diuji ulang, bukan dibalik otomatis.
4. `@nuxt/ui` menyediakan komponen siap pakai, tetapi tokennya wajib dipetakan ke sistem ini. Komponen dengan gaya bawaan yang tidak dipetakan adalah pelanggaran.
5. Belum ada render nyata yang diperiksa. Dokumen ini adalah aturan, bukan bukti tampilan sudah benar. Verifikasi visual pertama terjadi setelah M0 menghasilkan halaman.
6. Target performa §4.8 (3 detik pada 3G lambat) adalah target, belum hasil pengukuran pada aplikasi ini. Ukur dengan Lighthouse pada M4 sebelum angka itu dipakai sebagai klaim.
7. Deteksi keyboard HP untuk menyembunyikan nav bawah belum punya API tunggal yang andal. `visualViewport` membantu tetapi berperilaku berbeda di iOS dan Android. Perilaku ini harus diuji pada perangkat nyata di M3; jangan diasumsikan berhasil.
8. `backdrop-filter` adalah Baseline sejak September 2024 menurut MDN. Perangkat lebih lama mungkin tidak mendukung, karena itu fallback solid wajib, bukan opsional.
