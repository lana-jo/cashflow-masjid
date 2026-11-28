-- 12: index pencarian deskripsi.
-- Butuh pg_trgm, jadi hanya jalan di Supabase (bukan Postgres polos).
-- Harness uji melewati setiap migrasi yang namanya memuat `_supabase`.

create index transactions_description_trgm_idx
  on transactions using gin (description gin_trgm_ops);

create index funds_name_trgm_idx
  on funds using gin (name gin_trgm_ops);
