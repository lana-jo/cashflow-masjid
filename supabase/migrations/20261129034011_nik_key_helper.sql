-- 25: NIK wajib benar-benar terenkripsi.
--
-- private.encrypt_nik() dan decrypt_nik() (migrasi 17) membaca
-- current_setting('app.nik_key'), tetapi tidak ada satu pun kode yang
-- men-set GUC itu. Akibatnya pgp_sym_encrypt dipanggil dengan kunci NULL,
-- selalu melempar, lalu jatuh ke cabang cadangan
-- convert_to(reverse(nik)). NIK tersimpan sebagai teks terbalik.
-- Diverifikasi live 2026-11-29: encrypt_nik('1234567890123456') menghasilkan
-- byte "6543..." yang bisa dibalik siapa pun yang membuka tabel.
--
-- Perbaikan: kunci disimpan di tabel private.nik_key, dibaca helper, dan
-- helper TIDAK punya jalur cadangan yang berhasil tanpa enkripsi. Bila
-- kunci kosong, insert ditolak:
--   - NIK terbaca jauh lebih buruk daripada insert gagal;
--   - kegagalan senyap seperti ini yang membuat bug di atas lolos 24 jam.
--
-- Tabel dan kunci dibuat di migrasi terpisah yang hanya berjalan di
-- Supabase (pgcrypto tidak ada di PGlite). Di Postgres tanpa kunci,
-- sekali pun ada yang memanggil encrypt_nik, hasilnya galat, bukan teks.

create or replace function private.current_nik_key()
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_key text;
begin
  -- Dipanggil hanya bila tabel ada. Tanpa tabel/kunci: NULL, dan
  -- encrypt_nik akan melempar.
  begin
    execute 'select key_value from private.nik_key where id = true' into v_key;
  exception when undefined_table then
    v_key := null;
  end;

  return v_key;
end;
$$;

revoke execute on function private.current_nik_key() from public, anon, authenticated;

create or replace function private.encrypt_nik(p_nik text)
returns bytea
language plpgsql
stable
security definer
-- `extensions` wajib ada di search_path: pgp_sym_encrypt dipasang di
-- skema itu oleh Supabase, bukan public. Inilah sebab asli bug 2026-11-29:
-- fungsinya tidak ditemukan, exception tertangkap, lalu jatuh ke cabang
-- cadangan yang menyimpan teks terbalik.
set search_path = public, extensions, pg_temp
as $$
declare
  v_key text := private.current_nik_key();
begin
  if p_nik is null then
    return null;
  end if;

  if v_key is null or length(v_key) = 0 then
    raise exception 'kunci enkripsi NIK belum disiapkan; NIK tidak boleh disimpan tanpa enkripsi'
      using errcode = 'check_violation';
  end if;

  return pgp_sym_encrypt(p_nik, v_key);
end;
$$;

create or replace function private.decrypt_nik(p_encrypted bytea)
returns text
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_key text := private.current_nik_key();
begin
  if p_encrypted is null then
    return null;
  end if;

  if v_key is null or length(v_key) = 0 then
    raise exception 'kunci enkripsi NIK belum disiapkan; kolom ini tidak bisa didekripsi'
      using errcode = 'check_violation';
  end if;

  return pgp_sym_decrypt(p_encrypted, v_key);
end;
$$;

revoke execute on function private.encrypt_nik(text) from public, anon, authenticated;
revoke execute on function private.decrypt_nik(bytea) from public, anon, authenticated;

-- Dekripsi untuk admin: satu-satunya jalan membaca NIK dalam bentuk asli.
-- Dipanggil server sebagai service role setelah admin-guard. Anon tidak
-- bisa memanggilnya; authenticated juga tidak (butuh service role).
create or replace function public.admin_mustahik_nik(p_mustahik_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  return private.decrypt_nik(
    (select nik_encrypted from public.mustahik where id = p_mustahik_id)
  );
end;
$$;

revoke execute on function public.admin_mustahik_nik(uuid) from public, anon, authenticated;
grant execute on function public.admin_mustahik_nik(uuid) to service_role;
