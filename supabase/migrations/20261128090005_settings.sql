-- 04: identitas masjid dan rekening donasi.
-- Semua nilai di sini adalah data, bukan konstanta kode (D9). Baris awal
-- dibuat kosong supaya aplikasi bisa hidup sebelum data diisi lewat UI.

create table mosque_settings (
  id boolean primary key default true,
  name text not null default '',
  name_en text,
  address text not null default '',
  logo_path text,
  contact_phone text,
  contact_email text,
  qris_path text,
  dkm_chair_name text,
  timezone text not null default 'Asia/Jakarta',
  locale_default text not null default 'id' check (locale_default in ('id', 'en')),
  signature_enabled boolean not null default false,
  -- Saldo dan laporan yang lebih lama dari tanggal ini tidak dihitung.
  ledger_start_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Hanya boleh ada satu baris pengaturan.
  constraint mosque_settings_single_row check (id)
);

create trigger mosque_settings_updated_at
  before update on mosque_settings
  for each row execute function private.set_updated_at();

insert into mosque_settings (id) values (true) on conflict (id) do nothing;

create table bank_accounts (
  id uuid primary key default gen_random_uuid(),
  bank_name text not null,
  account_number text not null,
  account_holder text not null,
  label text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bank_accounts_number_not_blank check (length(trim(account_number)) > 0)
);

create trigger bank_accounts_updated_at
  before update on bank_accounts
  for each row execute function private.set_updated_at();

alter table mosque_settings enable row level security;
alter table mosque_settings force row level security;
alter table bank_accounts enable row level security;
alter table bank_accounts force row level security;

-- Policy ada di migrasi 08 (rls), setelah semua tabel dan fungsi is_admin
-- dibuat. Memisahkannya per tabel membuat urutan migrasi tidak bisa dijaga.
