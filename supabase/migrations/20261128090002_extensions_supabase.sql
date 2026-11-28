-- 02: ekstensi Supabase.
-- Dipisah dari migrasi 01 karena pgcrypto dan pg_trgm tidak tersedia di
-- setiap instalasi Postgres (misalnya Postgres WASM yang dipakai harness
-- uji di CI). Di Supabase keduanya tersedia.
--
-- pgcrypto: enkripsi NIK mustahik (P1, migrasi 11).
-- pg_trgm:  index pencarian deskripsi transaksi.

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;
