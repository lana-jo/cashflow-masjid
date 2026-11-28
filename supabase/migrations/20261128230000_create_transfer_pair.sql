-- 20: transfer antar dana dalam satu transaksi database.
--
-- Sebelumnya endpoint Nuxt menginsert kaki transfer_out lalu kaki
-- transfer_in dalam dua permintaan terpisah. Kalau kaki kedua gagal
-- (periode tujuan terkunci, disconnect), kaki pertama tetap tersimpan:
-- saldo dana asal berkurang tanpas pasangan. Trigger B5 hanya
-- memvalidasi ketika pasangannya sudah ada, jadi ia tidak mencegah
-- keadaan yatim ini.
--
-- Solusinya: kedua kaki dibuat di dalam satu fungsi database, sehingga
-- keduanya commit atau keduanya batal. Kategori transfer per dana
-- dibuat sekali dan dipakai ulang lewat system_key, sama seperti
-- perilaku endpoint sebelumnya.
--
-- Dipanggil dari server sebagai service role setelah admin-guard
-- (origin, sesi, profil admin) lolos; fungsi ini murni logika bisnis.

create or replace function public.create_transfer_pair(
  p_from_fund uuid,
  p_to_fund uuid,
  p_amount bigint,
  p_occurred_on date,
  p_description text,
  p_created_by uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_transfer_id uuid;
  v_out_category uuid;
  v_in_category uuid;
begin
  if p_from_fund = p_to_fund then
    raise exception 'dana asal dan dana tujuan tidak boleh sama'
      using errcode = 'check_violation';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'nominal transfer harus positif'
      using errcode = 'check_violation';
  end if;

  -- Kategori transfer per dana dibuat sekali dan dipakai ulang.
  -- system_key adalah kunci idempotensinya (unique constraint).
  insert into public.categories (fund_id, direction, name, name_en, system_key, sort_order)
  values
    (p_from_fund, 'expense', 'Transfer Keluar', 'Transfer Out', 'transfer:expense:' || p_from_fund, 0),
    (p_to_fund, 'income', 'Transfer Masuk', 'Transfer In', 'transfer:income:' || p_to_fund, 0)
  on conflict (system_key) do nothing;
  select id into v_out_category
  from public.categories
  where system_key = 'transfer:expense:' || p_from_fund;

  select id into v_in_category
  from public.categories
  where system_key = 'transfer:income:' || p_to_fund;

  if v_out_category is null or v_in_category is null then
    raise exception 'kategori transfer tidak siap'
      using errcode = 'foreign_key_violation';
  end if;

  v_transfer_id := gen_random_uuid();

  -- Trigger B5 (check_transfer_pair) dan resolve_period_and_lock
  -- berlaku normal pada kedua insert. Kalau salah satu gagal, seluruh
  -- fungsi melempar dan tidak ada yang tersisa.
  insert into public.transactions (
    fund_id, category_id, type, amount, occurred_on, description,
    transfer_id, status, created_by
  ) values
    (p_from_fund, v_out_category, 'transfer_out', p_amount, p_occurred_on,
     p_description, v_transfer_id, 'published', p_created_by),
    (p_to_fund, v_in_category, 'transfer_in', p_amount, p_occurred_on,
     p_description, v_transfer_id, 'published', p_created_by);

  return v_transfer_id;
end;
$$;

revoke execute on function public.create_transfer_pair(uuid, uuid, bigint, date, text, uuid) from public;
grant execute on function public.create_transfer_pair(uuid, uuid, bigint, date, text, uuid) to service_role;
