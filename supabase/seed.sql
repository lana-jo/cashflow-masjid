-- Seed: data dasar yang harus ada supaya aplikasi bisa dipakai setelah
-- migrasi dijalankan. Tanpa ini, clone baru atau proyek Supabase baru
-- berupa halaman kosong tanpa pengguna dan tanpa dana.
--
-- Isi:
--   1. Empat dana milik masjid + kategori tetapnya.
--   2. Petunjuk pembuatan akun admin (tidak bisa dari SQL murni, lihat bawah).
--
-- Idempoten: aman dijalankan berulang (supabase db push bisa diulang),
-- semua insert memakai on conflict do nothing / where not exists.
-- Kategori "Saldo Awal" dibuat trigger migrasi 07 saat dana dibuat.
-- Kategori "Transfer Masuk/Keluar" dan "Penyaluran Zakat" dibuat saat
-- pertama dipakai (RPC migrasi 20, trigger migrasi 17), jadi seed tidak
-- membuatnya dan dana baru memang belum memilikinya.
--
-- Data transaksi, periode, mustahik, dan lampiran tidak di-seed: itu
-- data operasional, bukan data dasar. Masjid baru mulai dari nol.

-- ============ 1. Dana ============
-- code unik, kind salah satu dari enum fund_kind
-- (zakat, wakaf, infaq, umum, pembangunan, lainnya).
-- Trigger funds_create_opening_category otomatis membuat kategori
-- "Saldo Awal" per dana, jadi seed tidak membuatnya manual.

insert into funds (code, name, name_en, kind, description, sort_order)
values
  ('infaq-jumat', 'Infaq Jumat Berbagi', 'Friday Infaq', 'infaq', null, 0),
  ('pembangunan', 'Pembangunan Menara', 'Tower Construction', 'pembangunan', null, 0),
  ('zakat-maal', 'Zakat Maal', 'Zakat Maal', 'zakat', null, 0),
  ('operasional', 'Operasional', 'Operations', 'umum',
   'Biaya rutin masjid: konsumsi, listrik, peralatan, bisyaroh, dan lain-lain', 0)
on conflict (code) do nothing;

-- ============ 2. Kategori biasa ============
-- Kategori sistem (opening/transfer/distribution) dibuat trigger, jadi
-- yang di-seed hanya kategori yang dibuat bendahara lewat UI.
-- system_key dibiarkan null untuk kategori biasa.

insert into categories (fund_id, direction, name, name_en, sort_order)
select f.id, c.direction::tx_direction, c.name, c.name_en, c.sort_order
from (values
  ('infaq-jumat', 'income', 'Kotak Infaq Jumat', 'Friday Infaq Box', 1),
  ('infaq-jumat', 'income', 'Jumat 1', 'Friday 1', 2),
  ('infaq-jumat', 'income', 'Jumat 2', 'Friday 2', 3),
  ('infaq-jumat', 'income', 'Jumat 3', 'Friday 3', 4),
  ('infaq-jumat', 'income', 'Jumat 4', 'Friday 4', 5),
  ('infaq-jumat', 'income', 'Jumat 5', 'Friday 5', 6),
  ('pembangunan', 'income', 'Infaq / Lain-lain', 'Infaq / Others', 1),
  ('zakat-maal', 'income', 'Zakat Maal', 'Zakat Maal', 1),
  ('operasional', 'income', 'Infaq / Lain-lain', 'Infaq / Others', 1),
  ('operasional', 'expense', 'Bisyaroh Marbot', 'Marboice Stipend', 1),
  ('operasional', 'expense', 'Konsumsi Pengajian', 'Assembly Refreshments', 2),
  ('operasional', 'expense', 'Listrik', 'Electricity', 3),
  ('operasional', 'expense', 'Peralatan/Sarpras', 'Equipment/Facilities', 4),
  ('operasional', 'expense', 'Lain-lain', 'Others', 5)
) as c(fund_code, direction, name, name_en, sort_order)
join funds f on f.code = c.fund_code
where not exists (
  select 1 from categories existing
  where existing.fund_id = f.id
    and existing.direction = c.direction::tx_direction
    and existing.name = c.name
);

-- ============ 3. Akun admin ============
-- Tidak bisa dari SQL murni: auth.users adalah skema internal Supabase
-- dan tidak boleh diinsert langsung (dilarang oleh Supabase, bisa
-- merusak relasi auth). Ada dua cara yang didukung:
--
-- a. Supabase Dashboard → Authentication → Users → Add user
--    (isi email + password, centang "Auto Confirm User"),
--    lalu jalankan:
--
--      insert into profiles (id, role, is_active)
--      select id, 'admin', true from auth.users where email = '<email>'
--      on conflict (id) do nothing;
--
-- b. Buat lewat API admin (service role) dari mesin tepercaya:
--
--      curl -X POST "$SUPABASE_URL/auth/v1/admin/users" \
--        -H "apikey: $SERVICE_ROLE" \
--        -H "Authorization: Bearer $SERVICE_ROLE" \
--        -H "Content-Type: application/json" \
--        -d '{"email":"...","password":"...","email_confirm":true}'
--      # lalu insert profiles seperti di (a), memakai id dari respon.
--
-- Tanpa baris di profiles, login gagal dengan 401 meski kredensial
-- benar: guard memverifikasi profil admin sebelum sesi diberikan.

-- ============ 4. Rekening donasi (opsional) ============
-- Kosong secara sengaja: nomor rekening masjid tidak boleh diisi
-- placeholder. Diisi lewat Admin → Pengaturan setelah deploy.
