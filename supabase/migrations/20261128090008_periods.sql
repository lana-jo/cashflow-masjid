-- 07: periode buku dan snapshot saldo.
-- Snapshot adalah dasar laporan publik: laporan yang sudah terbit tidak
-- bergeser ketika transaksi lama dikoreksi (SPEC §2.5).

create table periods (
  id uuid primary key default gen_random_uuid(),
  year_month date not null unique,
  status period_status not null default 'open',
  closed_at timestamptz,
  published_at timestamptz,
  signature_hash text,
  signed_by text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- year_month selalu tanggal 1, supaya satu bulan hanya punya satu baris.
  constraint periods_first_of_month check (date_trunc('month', year_month) = year_month),
  constraint periods_closed_has_timestamp
    check (status = 'open' or closed_at is not null),
  constraint periods_published_has_timestamp
    check (status <> 'published' or published_at is not null)
);

create trigger periods_updated_at
  before update on periods
  for each row execute function private.set_updated_at();

create table period_fund_snapshots (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references periods (id) on delete cascade,
  fund_id uuid not null references funds (id) on delete restrict,
  opening_balance bigint not null,
  total_income bigint not null,
  total_expense bigint not null,
  closing_balance bigint not null,
  created_at timestamptz not null default now(),
  constraint period_fund_snapshots_unique unique (period_id, fund_id),
  -- Snapshot harus konsisten secara aritmetika. Ini pengaman terhadap
  -- bug hitung: lebih baik gagal keras daripada menerbitkan laporan salah.
  constraint period_fund_snapshots_arithmetic
    check (closing_balance = opening_balance + total_income - total_expense)
);

create index period_fund_snapshots_period_idx on period_fund_snapshots (period_id);

alter table periods enable row level security;
alter table periods force row level security;
alter table period_fund_snapshots enable row level security;
alter table period_fund_snapshots force row level security;

