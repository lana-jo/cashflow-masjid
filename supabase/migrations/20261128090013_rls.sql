-- 08: RLS dan policy, satu tempat.
--
-- Policy sengaja dikumpulkan di sini, bukan tersebar per migrasi tabel.
-- Alasannya urutan: policy memakai private.is_admin(), yang baru ada
-- setelah `profiles` dibuat. Menaruh policy di migrasi pembuatan tabelnya
-- berarti tabel pertama punya policy yang memanggil fungsi yang belum ada.
--
-- Konvensi:
--   anon          : hanya baca view publik (migrasi 13) dan data donasi
--   authenticated : admin penuh bila profil aktif ber-role admin
--   tulis         : hanya lewat policy admin
--   tabel mentah  : `revoke all` dari anon, RLS force

-- ---------------------------------------------------------------- settings

create policy mosque_settings_public_read on mosque_settings
  for select to anon, authenticated using (true);

create policy bank_accounts_public_read on bank_accounts
  for select to anon, authenticated using (is_active);

create policy mosque_settings_admin_write on mosque_settings
  for all to authenticated using (private.is_admin()) with check (private.is_admin());

create policy bank_accounts_admin_write on bank_accounts
  for all to authenticated using (private.is_admin()) with check (private.is_admin());

-- ------------------------------------------------------------------ funds

create policy funds_public_read on funds
  for select to anon, authenticated using (is_active);

create policy categories_public_read on categories
  for select to anon, authenticated using (is_active);

create policy funds_admin_write on funds
  for all to authenticated using (private.is_admin()) with check (private.is_admin());

create policy categories_admin_write on categories
  for all to authenticated using (private.is_admin()) with check (private.is_admin());

-- ---------------------------------------------------------------- periods

create policy periods_public_read on periods
  for select to anon, authenticated using (status = 'published');

create policy periods_admin_write on periods
  for all to authenticated using (private.is_admin()) with check (private.is_admin());

-- Snapshot hanya dibaca; tulis hanya lewat close_period() (B9).
create policy period_fund_snapshots_public_read on period_fund_snapshots
  for select to anon, authenticated
  using (exists (
    select 1 from periods p
    where p.id = period_fund_snapshots.period_id and p.status = 'published'
  ));

create policy period_fund_snapshots_admin_read on period_fund_snapshots
  for select to authenticated using (private.is_admin());

revoke insert, update, delete on period_fund_snapshots from anon, authenticated;

-- ----------------------------------------------------------- transactions

-- Tabel mentah tertutup untuk anon. Publik membaca lewat view (migrasi 13).
create policy transactions_admin_all on transactions
  for all to authenticated using (private.is_admin()) with check (private.is_admin());

revoke all on transactions from anon;

-- ------------------------------------------------------------ attachments

create policy attachments_admin_all on attachments
  for all to authenticated using (private.is_admin()) with check (private.is_admin());

-- Halaman publik membaca lampiran lewat server route dengan signed URL,
-- jadi anon sendiri tidak diberi policy baca.
revoke all on attachments from anon;
