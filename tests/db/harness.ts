// Harness uji database: Postgres sungguhan (PGlite, WASM) tanpa Docker.
//
// Yang ditiru dari Supabase: skema `auth`, `auth.uid()`, role `anon` /
// `authenticated` / `service_role`. Yang tidak ada: pgcrypto dan pg_trgm,
// jadi migrasi yang namanya memuat `_supabase` dilewati. Konsekuensinya
// index pencarian teks tidak diuji di sini, dan itu disebut di CHANGELOG.

import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'

const MIGRATION_DIR = 'supabase/migrations'

/** Migrasi yang butuh ekstensi hanya-Supabase, dilewati di Postgres polos. */
const SUPABASE_ONLY = /_supabase\.sql$/

/** Migrasi yang menyentuh skema storage (hanya ada di Supabase sungguhan). */
const STORAGE_ONLY = /_storage\.sql$/

export interface TestDatabase {
  db: PGlite
  close: () => Promise<void>
}

/**
 * Membuat database kosong dengan shim Supabase lalu menjalankan setiap
 * migrasi berurutan. Gagal keras bila satu migrasi pun error: migrasi yang
 * diam-diam terlewat lebih berbahaya daripada migrasi yang gagal.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  const db = await PGlite.create()

  await db.exec(`
    create schema if not exists auth;

    create table if not exists auth.users (
      id uuid primary key,
      email text not null
    );

    -- Tiruan auth.uid(): membaca klaim dari GUC, sama seperti Supabase.
    create or replace function auth.uid()
    returns uuid
    language sql
    stable
    as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;

    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then
        create role anon nologin;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then
        create role authenticated nologin;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then
        create role service_role nologin bypassrls;
      end if;
    end $$;

    grant usage on schema public to anon, authenticated, service_role;

    -- Postgres polos tidak punya pemberian hak dari Supabase, jadi harness
    -- menirunya: admin beroperasi lewat role authenticated yang diberi
    -- hak penuh sebelum revoke all di migrasi 13 menutup tabel dari anon.
    grant all on all tables in schema public to authenticated;
    grant all on all sequences in schema public to authenticated;
    grant all on all functions in schema public to authenticated;
    -- Pengaturan awal supaya grant berlaku juga untuk tabel yang dibuat
    -- migrasi berikutnya.
    alter default privileges in schema public grant all on tables to authenticated;
    alter default privileges in schema public grant all on sequences to authenticated;
    alter default privileges in schema public grant all on functions to authenticated;
  `)

  const files = (await readdir(MIGRATION_DIR)).filter((f) => f.endsWith('.sql')).sort()
  const applied: string[] = []
  const skipped: string[] = []

  for (const file of files) {
    if (SUPABASE_ONLY.test(file) || STORAGE_ONLY.test(file)) {
      skipped.push(file)
      continue
    }

    const sql = await readFile(join(MIGRATION_DIR, file), 'utf8')
    try {
      await db.exec(sql)
      applied.push(file)
    } catch (error) {
      // Dibungkus dengan cause supaya pesan asli Postgres (nama constraint,
      // baris bermasalah) tidak hilang saat migrasi gagal.
      throw new Error(`Migrasi ${file} gagal`, { cause: error })
    }
  }

  // Skema `private` baru ada setelah migrasi 01, jadi haknya diberikan di sini.
  await db.exec(`
    grant all on all functions in schema private to authenticated;
    alter default privileges in schema private grant all on functions to authenticated;
  `)

  return {
    db,
    close: async () => {
      await db.close()
    }
  }
}

/** Menjalankan blok sebagai pengguna tertentu, lalu mengembalikan GUC. */
export async function asUser<T>(
  db: PGlite,
  userId: string | null,
  fn: () => Promise<T>
): Promise<T> {
  await db.exec(`select set_config('request.jwt.claim.sub', '${userId ?? ''}', false)`)
  await db.exec(`set role ${userId ? 'authenticated' : 'anon'}`)
  try {
    return await fn()
  } finally {
    await db.exec('reset role')
    await db.exec(`select set_config('request.jwt.claim.sub', '', false)`)
  }
}

/** Ringkasan migrasi yang dijalankan, untuk dilaporkan saat test selesai. */
export async function listMigrations(): Promise<{ applied: string[]; skipped: string[] }> {
  const files = (await readdir(MIGRATION_DIR)).filter((f) => f.endsWith('.sql')).sort()
  return {
    applied: files.filter((f) => !SUPABASE_ONLY.test(f) && !STORAGE_ONLY.test(f)),
    skipped: files.filter((f) => SUPABASE_ONLY.test(f) || STORAGE_ONLY.test(f))
  }
}
