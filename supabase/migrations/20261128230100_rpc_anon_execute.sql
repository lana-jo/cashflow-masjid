-- 21: cabut EXECUTE anon/authenticated dari fungsi transfer.
--
-- create_transfer_pair() baru saja dibuat (migrasi 20) dan langsung
-- bisa dipanggil anon: Supabase default privileges memberi EXECUTE ke
-- anon dan authenticated per-role, bukan lewat PUBLIC, jadi revoke
-- `from public` saja tidak menutupnya. Terbukti live: pemanggilan anon
-- mengembalikan galat FK, artinya fungsi dieksekusi.
--
-- Pelajaran yang sama dengan migrasi 18 (rpc_permissions), plus
-- perluasannya: revoke PUBLIC saja tidak cukup di project ini; revoke
-- anon dan authenticated juga, selalu.

revoke execute on function public.create_transfer_pair(uuid, uuid, bigint, date, text, uuid) from anon, authenticated;
