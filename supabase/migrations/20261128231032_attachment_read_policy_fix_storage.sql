-- 20: perbaikan policy baca storage receipts.
--
-- Policy receipts_public_read (migrasi 19) memanggil tabel public.attachments
-- dan public.transactions dari konteks role anon. Kedua tabel di-revoke
-- dari anon (migrasi 13), jadi evaluasi policy sendiri gagal dengan
-- "permission denied for table attachments" dan TIDAK ADA objek yang
-- bisa dibaca anon, termasuk yang memang sudah terbit. Ditemukan saat
-- verifikasi unggah-terbit di Supabase dev 2026-11-29.
--
-- Solusi: fungsi security definer private.attachment_is_public(path).
-- Fungsi berjalan sebagai pemiliknya (postgres), jadi tidak butuh grant
-- baca pada tabel dasar untuk role pemanggil, dan policy tinggal
-- memanggilnya. search_path dikunci supaya tidak bisa dialihkan.

create or replace function private.attachment_is_public(p_path text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  return exists (
    select 1
    from public.attachments a
    join public.transactions t on t.id = a.transaction_id
    where a.storage_path = p_path
      and a.redaction_status <> 'pending'
      and t.status = 'published'
      and t.deleted_at is null
  );
end;
$$;

drop policy if exists receipts_public_read on storage.objects;
create policy receipts_public_read on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'receipts'
    and private.attachment_is_public(storage.objects.name)
  );

-- Hak baca pada storage.objects untuk role yang memakai API storage.
-- Tanpa ini policy tidak pernah dievaluasi (permission denied di
-- information_schema.role_table_grants, bukan di policy).
grant select on storage.objects to anon, authenticated;
