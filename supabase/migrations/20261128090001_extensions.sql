-- 01: skema privat untuk helper.
-- Ekstensi yang hanya tersedia di Postgres terkelola dipisah ke migrasi
-- 02, supaya skema inti bisa dijalankan dan diuji pada Postgres polos.

-- Helper internal tidak boleh terlihat atau terpanggil dari PostgREST.
create schema if not exists private;

revoke all on schema private from public;
grant usage on schema private to postgres, service_role, authenticated;
