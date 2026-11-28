-- 02: enum domain.
-- Nilai enum sengaja stabil; menambah nilai memakai `alter type ... add value`
-- di migrasi baru, bukan mengedit berkas ini.

create type fund_kind as enum ('zakat', 'wakaf', 'infaq', 'umum', 'pembangunan', 'lainnya');

create type tx_direction as enum ('income', 'expense');

create type tx_type as enum ('income', 'expense', 'opening', 'transfer_in', 'transfer_out');

create type tx_status as enum ('draft', 'published');

create type period_status as enum ('open', 'closed', 'published');

create type asnaf as enum (
  'fakir', 'miskin', 'amil', 'muallaf',
  'riqab', 'gharim', 'fisabilillah', 'ibnu_sabil'
);

create type redaction_status as enum ('pending', 'redacted', 'no_pii');

create type import_source as enum ('csv', 'xlsx', 'gsheet');
