-- 03: helper bersama.
-- Semua fungsi di sini security definer supaya bisa membaca tabel yang
-- RLS-nya tertutup untuk pemanggil, tanpa membuka tabel itu ke anon.
--
-- `private.is_admin()` tidak ada di sini: ia membaca `profiles`, yang baru
-- dibuat di migrasi 05. SQL function memvalidasi tabel saat dibuat, jadi
-- ia harus dibuat setelah tabelnya. Tempatnya di migrasi 05 bagian bawah.

-- Trigger generik untuk updated_at. Dipasang per tabel yang punya kolom itu.
create or replace function private.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
