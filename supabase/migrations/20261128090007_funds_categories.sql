-- 06: dana dan kategori.
-- Kategori selalu milik satu dana. Unique (fund_id, id) ada supaya
-- transaksi bisa memakai FK komposit (fund_id, category_id), yang
-- menegakkan B1 tanpa trigger.

create table funds (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  name_en text,
  kind fund_kind not null,
  description text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint funds_code_slug check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

create trigger funds_updated_at
  before update on funds
  for each row execute function private.set_updated_at();

create table categories (
  id uuid primary key default gen_random_uuid(),
  fund_id uuid not null references funds (id) on delete restrict,
  direction tx_direction not null,
  name text not null,
  name_en text,
  -- Penanda kategori sistem: 'Saldo Awal' dan 'Penyaluran Zakat'.
  -- Kategori sistem tidak boleh dihapus dan namanya tidak diubah lewat UI.
  system_key text unique,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_fund_id_unique unique (fund_id, id)
);

create trigger categories_updated_at
  before update on categories
  for each row execute function private.set_updated_at();

create index categories_fund_direction_idx on categories (fund_id, direction);

-- Setiap dana baru otomatis punya kategori "Saldo Awal".
-- Tanpa ini, saldo awal tidak bisa dicatat sebagai transaksi (D11).
create or replace function private.create_opening_category()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.categories (fund_id, direction, name, name_en, system_key, sort_order)
  values (new.id, 'income', 'Saldo Awal', 'Opening Balance', 'opening:' || new.id::text, 0)
  on conflict (system_key) do nothing;
  return new;
end;
$$;

create trigger funds_create_opening_category
  after insert on funds
  for each row execute function private.create_opening_category();

alter table funds enable row level security;
alter table funds force row level security;
alter table categories enable row level security;
alter table categories force row level security;

