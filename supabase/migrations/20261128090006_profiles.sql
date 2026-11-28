-- 05: profil admin.
-- Satu akun admin untuk MVP (D6), tetapi tabel sudah memuat role supaya
-- multi-peran nanti tidak butuh migrasi destruktif.

create table profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text,
  role text not null default 'admin' check (role in ('admin', 'treasurer', 'auditor')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at
  before update on profiles
  for each row execute function private.set_updated_at();

alter table profiles enable row level security;
alter table profiles force row level security;

-- Dipakai policy admin di hampir semua tabel. Baru bisa dibuat di sini
-- karena SQL function memvalidasi tabel yang dibacanya saat dibuat.
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.is_active
  );
$$;

-- Pengguna hanya bisa membaca profilnya sendiri; admin boleh membaca semua.
create policy profiles_read_own on profiles
  for select to authenticated using (id = auth.uid() or private.is_admin());

create policy profiles_admin_write on profiles
  for all to authenticated using (private.is_admin()) with check (private.is_admin());
