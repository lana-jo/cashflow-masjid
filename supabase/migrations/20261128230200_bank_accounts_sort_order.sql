-- 22: tambahkan sort_order ke view rekening donasi.
--
-- /donasi mengurutkan rekening berdasarkan sort_order, tapi view tidak
-- mengekspos kolom itu, jadi setiap pemanggilan /api/public/donate
-- 500 dengan "column v_public_bank_accounts.sort_order does not exist".
-- Ditemukan pada pentest 2026-11-29.

create or replace view v_public_bank_accounts as
select
  b.bank_name,
  b.account_number,
  b.account_holder,
  b.label,
  b.sort_order
from bank_accounts b
where b.is_active;

-- grant ulang: create or replace view mempertahankan grant yang ada,
-- tapi ditegaskan eksplisit supaya view tidak pernah hilang dari
-- schema cache anon.
grant select on v_public_bank_accounts to anon, authenticated;
