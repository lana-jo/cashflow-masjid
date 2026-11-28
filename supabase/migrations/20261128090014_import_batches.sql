-- 14: pencatatan impor data.
-- Satu impor bisa berisi ratusan baris. Baris transaksi hasil impor
-- menyimpan import_batch_id, sehingga satu impor bisa dibatalkan
-- seluruhnya tanpa menebak baris mana yang ikut.

create table import_batches (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  source import_source not null,
  row_count integer not null default 0,
  inserted integer not null default 0,
  skipped integer not null default 0,
  failed integer not null default 0,
  -- Pemetaan kolom berkas ke kolom aplikasi, disimpan agar impor yang sama
  -- bisa diulang tanpa memetakan ulang.
  mapping jsonb not null default '{}'::jsonb,
  error_log jsonb not null default '[]'::jsonb,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),

  constraint import_batches_counts_non_negative
    check (row_count >= 0 and inserted >= 0 and skipped >= 0 and failed >= 0)
);

alter table import_batches enable row level security;
alter table import_batches force row level security;

-- Riwayat impor hanya milik admin. Anon tidak berkepentingan dengan
-- operasi administratif.
revoke all on import_batches from anon;

-- Kolom pelacakan pada jurnal. Nullable karena transaksi manual tidak punya.
alter table transactions
  add column import_batch_id uuid references import_batches (id);
