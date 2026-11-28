-- 15: audit log append-only.
-- Jejak perubahan untuk audit internal DKM. Append-only berarti tidak ada
-- update maupun delete, termasuk dari admin. Kalau log bisa diubah, ia
-- bukan bukti.

create table audit_logs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_email text,
  table_name text not null,
  record_id text not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  before jsonb,
  after jsonb,
  ip text,
  user_agent text
);

create index audit_logs_table_record_idx on audit_logs (table_name, record_id);
create index audit_logs_at_idx on audit_logs (at desc);

-- Satu fungsi generik untuk semua tabel yang diaudit. Tabel dicatat dari
-- TG_TABLE_NAME, jadi tidak perlu satu fungsi per tabel.
create or replace function private.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_email text;
  v_record_id text;
begin
  select email into v_email from public.profiles where id = v_actor;

  if tg_op = 'DELETE' then
    v_record_id := old.id::text;
  else
    v_record_id := new.id::text;
  end if;

  insert into public.audit_logs (
    actor_id, actor_email, table_name, record_id, action, before, after
  )
  values (
    v_actor,
    v_email,
    tg_table_name,
    v_record_id,
    lower(tg_op),
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger transactions_audit
  after insert or update or delete on transactions
  for each row execute function private.write_audit_log();

create trigger funds_audit
  after insert or update or delete on funds
  for each row execute function private.write_audit_log();

create trigger categories_audit
  after insert or update or delete on categories
  for each row execute function private.write_audit_log();

create trigger periods_audit
  after insert or update or delete on periods
  for each row execute function private.write_audit_log();

create trigger mosque_settings_audit
  after insert or update or delete on mosque_settings
  for each row execute function private.write_audit_log();

create trigger bank_accounts_audit
  after insert or update or delete on bank_accounts
  for each row execute function private.write_audit_log();

create trigger profiles_audit
  after insert or update or delete on profiles
  for each row execute function private.write_audit_log();

alter table audit_logs enable row level security;
alter table audit_logs force row level security;

create policy audit_logs_admin_read on audit_logs
  for select to authenticated using (private.is_admin());

-- Append-only ditegakkan hak akses, bukan hanya konvensi. Tidak ada policy
-- insert untuk role aplikasi: baris hanya masuk lewat trigger security
-- definer di atas.
revoke insert, update, delete on audit_logs from anon, authenticated;
revoke all on audit_logs from anon;
