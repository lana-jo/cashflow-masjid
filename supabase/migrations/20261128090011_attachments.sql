-- 10: bukti transaksi dan aturan B7.
-- Setiap lampiran punya redaction_status. Lampiran berstatus 'pending'
-- belum boleh ikut terbit, karena bisa memuat nama donatur atau nomor
-- rekening yang tidak boleh tampil publik (SPEC §6).

create table attachments (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references transactions (id) on delete cascade,
  storage_path text not null unique,
  mime text not null,
  size_bytes bigint not null,
  width integer,
  height integer,
  redaction_status redaction_status not null default 'pending',
  caption text,
  created_at timestamptz not null default now(),

  -- Batas keras dari D17: 5 MB per berkas.
  constraint attachments_size_limit check (size_bytes > 0 and size_bytes <= 5 * 1024 * 1024),
  -- Batas 3 foto per transaksi ditegakkan trigger, bukan di sini,
  -- karena butuh hitung baris.
  constraint attachments_mime_allowed check (mime in ('image/webp', 'image/jpeg', 'image/png'))
);

create index attachments_transaction_idx on attachments (transaction_id);

create or replace function private.enforce_attachment_limit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.attachments
  where transaction_id = new.transaction_id;

  -- D17: maksimum 3 foto per transaksi. Anggaran storage 1 GB dihitung
  -- dari batas ini.
  if v_count >= 3 then
    raise exception 'transaksi % sudah punya 3 lampiran; batas maksimum tercapai', new.transaction_id
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger attachments_enforce_limit
  before insert on attachments
  for each row execute function private.enforce_attachment_limit();

-- B7: transaksi published di atas Rp1.000.000 wajib punya bukti, kecuali
-- admin mencatat alasannya. Diperiksa dari dua arah, karena keduanya bisa
-- melanggar aturan yang sama:
--   1. menerbitkan transaksi tanpa bukti
--   2. menghapus bukti terakhir dari transaksi yang sudah terbit
create or replace function private.assert_receipt_present(p_transaction_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tx transactions%rowtype;
  v_count integer;
begin
  select * into v_tx from public.transactions where id = p_transaction_id;

  if not found then
    return;
  end if;

  if v_tx.status <> 'published' or v_tx.deleted_at is not null or v_tx.amount <= 1000000 then
    return;
  end if;

  if v_tx.no_receipt_reason is not null and length(trim(v_tx.no_receipt_reason)) > 0 then
    return;
  end if;

  select count(*) into v_count
  from public.attachments
  where transaction_id = p_transaction_id;

  if v_count = 0 then
    raise exception 'transaksi % di atas Rp1.000.000 yang terbit wajib punya bukti atau alasan tanpa bukti', p_transaction_id
      using errcode = 'check_violation';
  end if;
end;
$$;

create or replace function private.on_transaction_published()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform private.assert_receipt_present(new.id);
  return new;
end;
$$;

create or replace function private.on_attachment_removed()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform private.assert_receipt_present(old.transaction_id);
  return old;
end;
$$;

create trigger transactions_enforce_receipt_required
  after insert or update of status, amount, no_receipt_reason on transactions
  for each row execute function private.on_transaction_published();

create trigger attachments_enforce_receipt_required
  after delete on attachments
  for each row execute function private.on_attachment_removed();

