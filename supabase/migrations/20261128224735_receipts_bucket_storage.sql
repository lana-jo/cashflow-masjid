-- 19: bucket privat untuk bukti transaksi.
--
-- Bucket 'receipts' privat: objek hanya bisa dibaca lewat signed URL
-- yang dibuat server (SPEC §6.2). Policy storage:
--   tulis  : hanya admin (profil admin aktif)
--   baca   : hanya lampiran yang tercatat di tabel attachments dan
--            transaksinya sudah published dan tidak di-soft-delete;
--            lampiran redaction_status 'pending' tidak pernah terbaca
--            publik karena view v_public_attachments menyaringnya dan
--            policy ini mengikuti aturan yang sama.
--
-- Nama path: {yyyy}/{uuid}.webp. Tidak dapat ditebak karena uuid.
--
-- Catatan penerapan: migrasi ini dijalankan di Supabase dev lewat
-- supabase db push; storage schema ada di sana, tidak di PGlite lokal.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts', 'receipts', false, 5 * 1024 * 1024,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 5 * 1024 * 1024,
      allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'];

-- Tulis: admin saja. Pemilik objek sengaja tidak diberi akses karena
-- unggah dilakukan server (service role), bukan klien admin.
create policy receipts_admin_write on storage.objects
  for all to authenticated
  using (
    bucket_id = 'receipts'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin' and p.is_active
    )
  )
  with check (
    bucket_id = 'receipts'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin' and p.is_active
    )
  );

-- Baca: lampiran transaksi terbit yang sudah melewati redaksi. Anon dan
-- authenticated sama-sama boleh; ini satu-satunya jalan baca publik.
create policy receipts_public_read on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'receipts'
    and exists (
      select 1
      from public.attachments a
      join public.transactions t on t.id = a.transaction_id
      where a.storage_path = storage.objects.name
        and a.redaction_status <> 'pending'
        and t.status = 'published'
        and t.deleted_at is null
    )
  );
