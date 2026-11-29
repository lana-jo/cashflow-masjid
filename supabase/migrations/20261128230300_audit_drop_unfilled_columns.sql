-- 23: hapus kolom audit_logs.ip dan user_agent.
--
-- Kedua kolom dideklarasikan (SPEC §2.9) tapi tidak pernah diisi:
-- trigger di database tidak bisa melihat header HTTP, dan tidak ada
-- jalur aplikasi yang mengisinya. Kolom yang selalu NULL menjanjeungkan
-- jejak yang tidak ada. Kalau nanti jejak permintaan dibutuhkan, cara
-- yang benar adalah RPC dari server yang membawa context request.
--
-- Ditemukan pada pentest 2026-11-29 (P3).

alter table audit_logs
  drop column if exists ip,
  drop column if exists user_agent;
