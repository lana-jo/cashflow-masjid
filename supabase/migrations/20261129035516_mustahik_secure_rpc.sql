-- 27: RPC mustahik supaya NIK tidak pernah ditulis langsung sebagai bytea
-- dari klien.
--
-- Sebelum ini, insert mustahik harus mengirim nik_encrypted yang sudah
-- terenkripsi, padahal enkripsi hanya bisa dilakukan database (kunci ada
-- di private.nik_key). Akibatnya aplikasi tidak punya jalan sah untuk
-- menyimpan NIK sama sekali. RPC ini menerima NIK sebagai teks,
-- mengenkripsinya di dalam database, dan tidak pernah mengembalikannya.
--
-- Semua security definer, revoke dari public/anon/authenticated, grant
-- hanya service_role (pola D25). Dipanggil server setelah admin-guard.

create or replace function public.insert_mustahik_secure(
  p_name text,
  p_asnaf asnaf,
  p_nik text default null,
  p_address text default null,
  p_phone text default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_id uuid;
begin
  if p_name is null or length(trim(p_name)) = 0 then
    raise exception 'nama mustahik wajib diisi' using errcode = 'check_violation';
  end if;

  insert into public.mustahik (name, asnaf, nik_encrypted, address, phone, notes)
  values (
    trim(p_name),
    p_asnaf,
    case when p_nik is null or length(trim(p_nik)) = 0
         then null
         else private.encrypt_nik(trim(p_nik))
    end,
    nullif(trim(coalesce(p_address, '')), ''),
    nullif(trim(coalesce(p_phone, '')), ''),
    nullif(trim(coalesce(p_notes, '')), '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.update_mustahik_secure(
  p_id uuid,
  p_name text default null,
  p_asnaf asnaf default null,
  p_nik text default null,
  p_address text default null,
  p_phone text default null,
  p_notes text default null,
  p_is_active boolean default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if not exists (select 1 from public.mustahik where id = p_id) then
    raise exception 'mustahik % tidak ditemukan', p_id using errcode = 'no_data_found';
  end if;

  update public.mustahik
  set name = coalesce(nullif(trim(coalesce(p_name, '')), ''), name),
      asnaf = coalesce(p_asnaf, asnaf),
      -- NIK string kosong berarti hapus; NULL berarti tidak diubah.
      nik_encrypted = case
        when p_nik is null then nik_encrypted
        when length(trim(p_nik)) = 0 then null
        else private.encrypt_nik(trim(p_nik))
      end,
      address = coalesce(nullif(trim(coalesce(p_address, '')), ''), address),
      phone = coalesce(nullif(trim(coalesce(p_phone, '')), ''), phone),
      notes = coalesce(nullif(trim(coalesce(p_notes, '')), ''), notes),
      is_active = coalesce(p_is_active, is_active)
  where id = p_id;
end;
$$;

-- Baca NIK satu mustahik. Dipakai tombol "Lihat NIK"; tidak ada daftar
-- yang memuat NIK.
create or replace function public.read_mustahik_nik(p_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  return private.decrypt_nik(
    (select nik_encrypted from public.mustahik where id = p_id)
  );
end;
$$;

revoke execute on function public.insert_mustahik_secure(text, asnaf, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.update_mustahik_secure(uuid, text, asnaf, text, text, text, text, boolean) from public, anon, authenticated;
revoke execute on function public.read_mustahik_nik(uuid) from public, anon, authenticated;

grant execute on function public.insert_mustahik_secure(text, asnaf, text, text, text, text) to service_role;
grant execute on function public.update_mustahik_secure(uuid, text, asnaf, text, text, text, text, boolean) to service_role;
grant execute on function public.read_mustahik_nik(uuid) to service_role;

-- admin_mustahik_nik(uuid) dari migrasi 25 digantikan oleh
-- read_mustahik_nik; dibuang supaya tidak ada dua pintu yang sama.
drop function if exists public.admin_mustahik_nik(uuid);
