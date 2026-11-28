-- 08b: prosedur tutup buku.
-- Snapshot tidak dihitung di aplikasi: satu fungsi di database, supaya
-- angka laporan dan angka kas tidak mungkin berbeda.

create or replace function public.close_period(p_period_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_status period_status;
  v_draft_count integer;
begin
  select status into v_status from public.periods where id = p_period_id for update;

  if v_status is null then
    raise exception 'periode % tidak ditemukan', p_period_id
      using errcode = 'foreign_key_violation';
  end if;

  if v_status <> 'open' then
    raise exception 'periode % berstatus %, tidak bisa ditutup lagi', p_period_id, v_status
      using errcode = 'check_violation';
  end if;

  -- B8: semua transaksi harus published atau dihapus sebelum buku ditutup.
  -- Transaksi draft berarti bendahara belum selesai; menutupnya akan
  -- menerbitkan laporan yang tidak lengkap.
  select count(*) into v_draft_count
  from public.transactions
  where period_id = p_period_id
    and status = 'draft'
    and deleted_at is null;

  if v_draft_count > 0 then
    raise exception 'masih ada % transaksi draft pada periode ini', v_draft_count
      using errcode = 'check_violation';
  end if;

  -- Saldo akhir dihitung di insert, bukan update setelahnya. Check constraint
  -- `period_fund_snapshots_arithmetic` menolak baris yang angkanya tidak
  -- konsisten, jadi memasukkan 0 lalu memperbaiki lewat update tidak akan
  -- pernah lolos: constraint dicek sebelum update sempat dijalankan.
  insert into public.period_fund_snapshots (
    period_id, fund_id, opening_balance, total_income, total_expense, closing_balance
  )
  select
    p_period_id,
    f.id,
    coalesce((
      select sum(case
        when t.type in ('income', 'opening', 'transfer_in') then t.amount
        else -t.amount
      end)
      from public.transactions t
      where t.fund_id = f.id
        and t.deleted_at is null
        and t.status = 'published'
        and t.occurred_on < p.year_month
    ), 0)::bigint,
    coalesce((
      select sum(t.amount)
      from public.transactions t
      where t.fund_id = f.id
        and t.deleted_at is null
        and t.status = 'published'
        and t.type in ('income', 'transfer_in')
        and t.occurred_on >= p.year_month
        and t.occurred_on < (p.year_month + interval '1 month')
    ), 0)::bigint,
    coalesce((
      select sum(t.amount)
      from public.transactions t
      where t.fund_id = f.id
        and t.deleted_at is null
        and t.status = 'published'
        and t.type in ('expense', 'transfer_out')
        and t.occurred_on >= p.year_month
        and t.occurred_on < (p.year_month + interval '1 month')
    ), 0)::bigint,
    coalesce((
      select sum(case
        when t.type in ('income', 'opening', 'transfer_in') then t.amount
        else -t.amount
      end)
      from public.transactions t
      where t.fund_id = f.id
        and t.deleted_at is null
        and t.status = 'published'
        and t.occurred_on < (p.year_month + interval '1 month')
    ), 0)::bigint
  from public.funds f
  cross join public.periods p
  where p.id = p_period_id
  on conflict (period_id, fund_id) do nothing;

  update public.periods
  set status = 'closed', closed_at = now()
  where id = p_period_id;
end;
$$;

-- Publikasi periode: mengunci permanen dan menandai terlihat publik.
-- Dibuat terpisah dari close_period supaya DKM bisa memeriksa laporan
-- sebelum menerbitkannya.
create or replace function public.publish_period(p_period_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_status period_status;
begin
  select status into v_status from public.periods where id = p_period_id for update;

  if v_status is null then
    raise exception 'periode % tidak ditemukan', p_period_id
      using errcode = 'foreign_key_violation';
  end if;

  if v_status <> 'closed' then
    raise exception 'periode harus ditutup dulu (status sekarang: %)', v_status
      using errcode = 'check_violation';
  end if;

  update public.periods
  set status = 'published', published_at = now()
  where id = p_period_id;
end;
$$;
