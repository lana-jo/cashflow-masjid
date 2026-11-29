-- 26: tabel kunci enkripsi NIK (hanya Supabase, butuh pgcrypto).
--
-- Dipisah dari migrasi helper karena PGlite di harness tidak punya
-- pgcrypto; tanpa spasi di nama akhir, harness akan gagal menjalankan
-- migrasi ini. Akhiran _supabase membuat harness melewatinya.

create table if not exists private.nik_key (
  id boolean primary key default true check (id),
  key_value text not null,
  created_at timestamptz not null default now()
);

-- Satu baris saja. Kunci acak 32 byte (base64), dibuat sekali saat migrasi.
-- Tidak pernah ditampilkan di aplikasi: tidak ada route yang membacanya.
-- gen_random_bytes ada di skema `extensions` pada Supabase, bukan public;
-- search_path migrasi tidak selalu memuatnya.
insert into private.nik_key (id, key_value)
values (true, encode(extensions.gen_random_bytes(32), 'base64'))
on conflict (id) do nothing;

revoke all on private.nik_key from public, anon, authenticated;
