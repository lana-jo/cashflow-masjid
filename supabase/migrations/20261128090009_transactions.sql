-- 08: jurnal transaksi. Tabel inti aplikasi.
-- Aturan B1-B6 hidup di sini sebagai constraint dan trigger, bukan validasi
-- aplikasi (D12, SPEC §3).

create table transactions (
  id uuid primary key default gen_random_uuid(),
  fund_id uuid not null references funds (id) on delete restrict,
  category_id uuid not null,
  type tx_type not null,
  amount bigint not null,
  occurred_on date not null,
  period_id uuid references periods (id),
  description text not null default '',
  donor_name text,
  method text check (method in ('cash', 'transfer', 'qris', 'other')),
  reference_no text,
  -- Bukan FK ke transactions: transfer_id adalah pengelompokan dua kaki
  -- transfer, bukan referensi ke satu baris. Memberinya FK membuat kaki
  -- pertama mustahil dimasukkan (id tujuannya belum ada).
  transfer_id uuid,
  distribution_id uuid,
  status tx_status not null default 'draft',
  no_receipt_reason text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,

  -- B6: nominal selalu positif. Tidak ada nilai negatif di jurnal.
  constraint transactions_amount_positive check (amount > 0),

  -- B1: kategori harus milik dana yang sama dengan transaksi.
  -- Ini composite FK; tanpa unique (fund_id, id) di categories, ini mustahil.
  constraint transactions_category_fund_match
    foreign key (fund_id, category_id) references categories (fund_id, id)
    on delete restrict,

  -- Tipe yang butuh penjelasan wajib punya deskripsi.
  constraint transactions_description_required
    check (type not in ('expense', 'opening') or length(trim(description)) > 0),

  -- Kaki transfer harus saling terhubung dan tidak jadi satu arah sendirian.
  constraint transactions_transfer_requires_type
    check ((transfer_id is null) = (type not in ('transfer_in', 'transfer_out')))
);

create trigger transactions_updated_at
  before update on transactions
  for each row execute function private.set_updated_at();

-- B2: arah kategori harus cocok dengan tipe transaksi.
create or replace function private.check_category_direction()
returns trigger
language plpgsql
as $$
declare
  v_direction tx_direction;
begin
  select c.direction into v_direction
  from public.categories c
  where c.id = new.category_id;

  if new.type in ('income', 'opening') and v_direction <> 'income' then
    raise exception 'kategori % bukan kategori pemasukan untuk tipe %', new.category_id, new.type
      using errcode = 'check_violation';
  end if;

  if new.type in ('expense', 'transfer_out') and v_direction <> 'expense' then
    raise exception 'kategori % bukan kategori pengeluaran untuk tipe %', new.category_id, new.type
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger transactions_check_category_direction
  before insert or update of fund_id, category_id, type on transactions
  for each row execute function private.check_category_direction();

-- B3: periode diisi otomatis dari tanggal, lalu dikunci bila sudah ditutup.
create or replace function private.resolve_period_and_lock()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_period_id uuid;
  v_status period_status;
begin
  select p.id, p.status into v_period_id, v_status
  from public.periods p
  where p.year_month = date_trunc('month', new.occurred_on)::date;

  if v_period_id is null then
    insert into public.periods (year_month)
    values (date_trunc('month', new.occurred_on)::date)
    returning id into v_period_id;
  elsif v_status <> 'open' then
    raise exception 'periode % sudah %, transaksi terkunci', new.occurred_on, v_status
      using errcode = 'check_violation';
  end if;

  new.period_id = v_period_id;
  return new;
end;
$$;

create trigger transactions_resolve_period_and_lock
  before insert or update of occurred_on on transactions
  for each row execute function private.resolve_period_and_lock();

-- B3 (bagian 2): transaksi di periode tertutup tidak boleh diubah atau dihapus.
create or replace function private.check_period_lock()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_status period_status;
begin
  select status into v_status from public.periods where id = old.period_id;

  if v_status is not null and v_status <> 'open' then
    raise exception 'transaksi berada di periode yang sudah %, tidak bisa diubah', v_status
      using errcode = 'check_violation';
  end if;

  -- UPDATE harus mengembalikan `new`, bukan `old`. Mengembalikan `old`
  -- membuat setiap perubahan diam-diam dibatalkan tanpa galat, dan itu
  -- bug yang tidak terlihat sampai ada test yang memeriksa hasilnya.
  -- DELETE mengabaikan nilai kembalian, jadi `old` aman di jalur itu.
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger transactions_check_period_lock
  before update or delete on transactions
  for each row execute function private.check_period_lock();

-- B5: transfer harus tepat dua kaki: satu transfer_out, satu transfer_in,
-- nominal sama, dana berbeda. Unique index menegakkan jumlah kaki;
-- trigger menegakkan nominal dan dana.
create unique index transactions_transfer_unique_leg
  on transactions (transfer_id, type)
  where transfer_id is not null;

create or replace function private.check_transfer_pair()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_out record;
  v_in record;
begin
  if new.transfer_id is null then
    return new;
  end if;

  if new.type in ('transfer_out', 'transfer_in') then
    if exists (
      select 1 from public.transactions t
      where t.transfer_id = new.transfer_id
        and t.id <> new.id
        and t.fund_id = new.fund_id
    ) then
      raise exception 'dua kaki transfer tidak boleh di dana yang sama'
        using errcode = 'check_violation';
    end if;
  end if;

  if new.type = 'transfer_out' then
    select * into v_in from public.transactions t
    where t.transfer_id = new.transfer_id and t.type = 'transfer_in';
    if found and (
      v_in.amount <> new.amount
      or v_in.occurred_on <> new.occurred_on
    ) then
      raise exception 'kaki transfer tidak cocok: nominal dan tanggal harus sama'
        using errcode = 'check_violation';
    end if;
  end if;

  if new.type = 'transfer_in' then
    select * into v_out from public.transactions t
    where t.transfer_id = new.transfer_id and t.type = 'transfer_out';
    if found and (
      v_out.amount <> new.amount
      or v_out.occurred_on <> new.occurred_on
    ) then
      raise exception 'kaki transfer tidak cocok: nominal dan tanggal harus sama'
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

create trigger transactions_check_transfer_pair
  before insert or update of transfer_id, amount, occurred_on, fund_id on transactions
  for each row execute function private.check_transfer_pair();

-- B4: dana kind = 'zakat' tidak boleh punya pengeluaran manual.
-- Harus trigger, bukan check constraint, karena perlu membaca tabel funds
-- dan subquery tidak diizinkan di dalam check.
create or replace function private.check_zakat_expense()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_kind fund_kind;
begin
  if new.type <> 'expense' or new.distribution_id is not null then
    return new;
  end if;

  select kind into v_kind from public.funds where id = new.fund_id;

  if v_kind = 'zakat' then
    raise exception 'dana zakat tidak boleh punya pengeluaran manual; gunakan penyaluran'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger transactions_check_zakat_expense
  before insert or update of type, fund_id, distribution_id on transactions
  for each row execute function private.check_zakat_expense();

create index transactions_period_status_idx on transactions (period_id, status);
create index transactions_fund_date_idx on transactions (fund_id, occurred_on desc);
create index transactions_category_idx on transactions (category_id);
create index transactions_date_idx on transactions (occurred_on) where deleted_at is null;
-- Index pencarian teks (gin_trgm_ops) ada di migrasi 02 bersama ekstensinya,
-- karena memerlukan pg_trgm yang tidak tersedia di semua Postgres.

alter table transactions enable row level security;
alter table transactions force row level security;

