-- 18: hak akses RPC tutup buku dan publikasi.
--
-- close_period() dan publish_period() dibuat security definer tanpa
-- REVOKE, jadi PUBLIC punya EXECUTE default: setiap role, termasuk anon,
-- bisa memanggilnya langsung ke PostgREST. Padahal keduanya mengubah
-- status periode: tutup buku menulis snapshot dan publikasi mengunci
-- transaksi permanen (B3).
--
-- REVOKE dari anon saja tidak cukup: hak itu datang dari grant ke PUBLIC
-- (`=X/...` di proacl), bukan dari grant per-role, jadi yang harus
-- dicabut `from public`. Pelajaran ini penting untuk setiap fungsi
-- security definer berikutnya: revoke PUBLIC selalu, grant per-role bila
-- memang perlu.
--
-- Alasan lewat REVOKE, bukan menambah cek is_admin() di dalam fungsi:
-- endpoint server sudah memanggil RPC sebagai service role SETELAH
-- admin-guard lolos (origin, sesi, profil admin). Fungsi tetap murni
-- logika bisnis; pemeriksaan identitas tinggal di guard.
--
-- Ditemukan pada pentest 2026-11-29: anon bisa memanggil RPC dan
-- menerima 409 "periode tidak ditemukan", artinya fungsi dieksekusi.

revoke execute on function public.close_period(uuid) from public;
revoke execute on function public.publish_period(uuid) from public;

-- service_role diberi eksplisit supaya pemanggilan dari endpoint server
-- (yang memakai service role) tidak bergantung pada kepemilikan fungsi.
grant execute on function public.close_period(uuid) to service_role;
grant execute on function public.publish_period(uuid) to service_role;
