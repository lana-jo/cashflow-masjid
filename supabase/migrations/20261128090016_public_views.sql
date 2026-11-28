-- 16: view publik.
-- Anon membaca laporan lewat view ini, tidak pernah lewat tabel mentah.
-- `donor_name` sengaja tidak ada di view mana pun: itu data pribadi, dan
-- kebocorannya tidak bisa diperbaiki setelah terbit.
--
-- Angka diambil dari snapshot yang sudah dibuat close_period() saat
-- tersedia. Laporan yang sudah terbit tidak bergeser ketika transaksi lama
-- dikoreksi (SPEC §2.5).

-- Saldo per dana, dihitung dari jurnal terbit. View ini untuk beranda dan
-- halaman per dana; snapshot dipakai untuk laporan bulanan yang terkunci.
create or replace view v_public_balances as
select
  f.id::text as fund_id,
  f.code,
  f.name,
  f.name_en,
  f.kind::text as kind,
  f.description,
  coalesce(sum(case
    when t.type in ('income', 'opening', 'transfer_in') then t.amount
    else -t.amount
  end), 0)::bigint as balance
from funds f
left join transactions t
  on t.fund_id = f.id
 and t.status = 'published'
 and t.deleted_at is null
where f.is_active
group by f.id, f.code, f.name, f.name_en, f.kind, f.description;

-- Daftar periode yang sudah terbit, untuk halaman /laporan.
create or replace view v_public_periods as
select
  p.id::text as period_id,
  p.year_month,
  p.published_at,
  p.notes,
  p.signature_hash,
  p.signed_by
from periods p
where p.status = 'published';

-- Detail laporan satu periode: snapshot per dana.
create or replace view v_public_period_funds as
select
  p.year_month,
  f.code,
  f.name,
  f.name_en,
  f.kind::text as kind,
  s.opening_balance,
  s.total_income,
  s.total_expense,
  s.closing_balance
from period_fund_snapshots s
join periods p on p.id = s.period_id
join funds f on f.id = s.fund_id
where p.status = 'published';

-- Ledger transaksi terbit, untuk halaman /transaksi.
-- donor_name tidak ada di sini, dan tidak boleh ditambahkan.
create or replace view v_public_ledger as
select
  t.id::text as transaction_id,
  t.fund_id::text,
  f.code as fund_code,
  c.name as category_name,
  c.name_en as category_name_en,
  t.type::text as type,
  t.amount,
  t.occurred_on,
  t.description,
  t.method::text as method,
  t.created_at
from transactions t
join funds f on f.id = t.fund_id
join categories c on c.id = t.category_id
where t.status = 'published'
  and t.deleted_at is null;

-- Lampiran milik transaksi terbit, untuk halaman /transaksi dan /galeri.
-- Baris lampiran transaksi draft tidak pernah tampil publik.
create or replace view v_public_attachments as
select
  a.id::text as attachment_id,
  a.transaction_id::text,
  a.storage_path,
  a.mime,
  a.caption
from attachments a
join transactions t on t.id = a.transaction_id
where t.status = 'published'
  and t.deleted_at is null
  and a.redaction_status <> 'pending';

-- Identitas masjid dan rekening donasi, untuk /donasi.
create or replace view v_public_mosque_info as
select
  m.name,
  m.name_en,
  m.address,
  m.contact_phone,
  m.contact_email,
  m.qris_path,
  m.dkm_chair_name
from mosque_settings m;

create or replace view v_public_bank_accounts as
select
  b.bank_name,
  b.account_number,
  b.account_holder,
  b.label
from bank_accounts b
where b.is_active;

-- Grant hanya ke view, bukan ke tabel dasarnya. Anon tidak bisa membaca
-- kolom lain walau tabel dasarnya lupa di-revoke.
grant select on v_public_balances to anon, authenticated;
grant select on v_public_periods to anon, authenticated;
grant select on v_public_period_funds to anon, authenticated;
grant select on v_public_ledger to anon, authenticated;
grant select on v_public_attachments to anon, authenticated;
grant select on v_public_mosque_info to anon, authenticated;
grant select on v_public_bank_accounts to anon, authenticated;

-- Policy admin untuk tabel operasional yang belum punya policy. Tanpa ini,
-- tabel ber-RLS menolak semua baris, termasuk untuk admin, dan fitur impor
-- tidak akan pernah bisa dipakai.
create policy import_batches_admin_all on import_batches
  for all to authenticated using (private.is_admin()) with check (private.is_admin());
