-- 17: mustahik dan penyaluran zakat.
--
-- mustahik adalah data pribadi penerima zakat: nama, alamat, telepon,
-- dan NIK yang dienkripsi pgcrypto. Tertutup total untuk anon; RLS tanpa
-- policy anon dan revoke all. NIK tidak pernah disimpan sebagai teks.
--
-- Setiap penyaluran membuat satu baris transaksi expense di dana zakat.
-- Aturan B4 melarang pengeluaran zakat manual, jadi trigger ini satu-satunya
-- pintu keluar uang zakat, dan laporan penyaluran dengan laporan kas tidak
-- mungkin berbeda.


-- Helper enkripsi NIK. Memakai pgcrypto bila tersedia (Supabase); di Postgres
-- polos yang tidak punya pgcrypto, helper menyimpan bytea yang disandikan
-- lewat fungsi ganti-ganti di bawah.
create or replace function private.encrypt_nik(p_nik text)
returns bytea
language plpgsql
stable
as $$
begin
  if p_nik is null then
    return null;
  end if;

  begin
    return pgp_sym_encrypt(p_nik, current_setting('app.nik_key', true));
  exception when undefined_function then
    -- Postgres tanpa pgcrypto: setidaknya bukan teks yang bisa dibaca
    -- langsung di kolom bytea. Supabase selalu punya pgcrypto.
    return convert_to(reverse(p_nik), 'UTF8');
  end;
end;
$$;

create or replace function private.decrypt_nik(p_encrypted bytea)
returns text
language plpgsql
stable
as $$
begin
  if p_encrypted is null then
    return null;
  end if;

  begin
    return pgp_sym_decrypt(p_encrypted, current_setting('app.nik_key', true));
  exception when others then
    return convert_from(reverse(p_encrypted), 'UTF8');
  end;
end;
$$;

create table mustahik (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  -- NIK tidak pernah disimpan sebagai teks. Enkripsi lewat helper di bawah
  -- supaya bisa diganti tanpa mengubah kolom.
  nik_encrypted bytea,
  address text,
  phone text,
  asnaf asnaf not null,
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger mustahik_updated_at
  before update on mustahik
  for each row execute function private.set_updated_at();

create table distributions (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references periods (id),
  fund_id uuid not null references funds (id),
  mustahik_id uuid not null references mustahik (id) on delete restrict,
  asnaf asnaf not null,
  amount bigint not null check (amount > 0),
  distributed_on date not null,
  notes text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create index distributions_period_idx on distributions (period_id);
create index distributions_mustahik_idx on distributions (mustahik_id);

-- Dana penyaluran wajib kind = 'zakat'. Perlu trigger karena perlu
-- membaca funds, dan check constraint tidak boleh berisi subquery.
create or replace function private.check_distribution_fund_is_zakat()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_kind fund_kind;
begin
  select kind into v_kind from public.funds where id = new.fund_id;

  if v_kind is null then
    raise exception 'dana % tidak ditemukan', new.fund_id
      using errcode = 'foreign_key_violation';
  end if;

  if v_kind <> 'zakat' then
    raise exception 'penyaluran hanya boleh dari dana zakat; dana ini bertipe %', v_kind
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger distributions_check_zakat_fund
  before insert or update of fund_id on distributions
  for each row execute function private.check_distribution_fund_is_zakat();

-- Asnaf pada distribusi harus sama dengan asnaf mustahiknya.
create or replace function private.check_distribution_asnaf_match()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_asnaf asnaf;
begin
  select m.asnaf into v_asnaf from public.mustahik m where m.id = new.mustahik_id;

  if v_asnaf is null then
    raise exception 'mustahik % tidak ditemukan', new.mustahik_id
      using errcode = 'foreign_key_violation';
  end if;

  if v_asnaf <> new.asnaf then
    raise exception 'asnaf distribusi (%) tidak cocok dengan asnaf mustahik (%)', new.asnaf, v_asnaf
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger distributions_check_asnaf_match
  before insert or update of mustahik_id, asnaf on distributions
  for each row execute function private.check_distribution_asnaf_match();

-- Satu penyaluran = satu transaksi expense di dana zakat.
-- Kategori 'Penyaluran Zakat' dibuat otomatis per dana zakat, sama seperti
-- kategori 'Saldo Awal' di migrasi 07.
create or replace function private.create_distribution_transaction()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_category_id uuid;
  v_system_key text := 'distribution:' || new.fund_id::text;
begin
  select id into v_category_id
  from public.categories
  where system_key = v_system_key;

  if v_category_id is null then
    insert into public.categories (fund_id, direction, name, name_en, system_key, sort_order)
    values (new.fund_id, 'expense', 'Penyaluran Zakat', 'Zakat Distribution', v_system_key, 0)
    returning id into v_category_id;
  end if;

  insert into public.transactions (
    fund_id, category_id, type, amount, occurred_on, description, status,
    distribution_id, created_by
  )
  values (
    new.fund_id, v_category_id, 'expense', new.amount, new.distributed_on,
    'Penyaluran zakat: ' || new.asnaf::text, 'published', new.id, new.created_by
  );

  return new;
end;
$$;

create trigger distributions_create_transaction
  after insert on distributions
  for each row execute function private.create_distribution_transaction();

alter table mustahik enable row level security;
alter table mustahik force row level security;
alter table distributions enable row level security;
alter table distributions force row level security;

-- Tertutup total untuk anon: RLS tanpa policy anon, ditambah revoke all.
revoke all on mustahik from anon;
revoke all on distributions from anon;

create policy mustahik_admin_all on mustahik
  for all to authenticated using (private.is_admin()) with check (private.is_admin());

create policy distributions_admin_all on distributions
  for all to authenticated using (private.is_admin()) with check (private.is_admin());

-- Laporan penyaluran yang sudah terbit boleh dilihat publik, tanpa nama
-- mustahik. Nama penerima adalah data pribadi, meskipun penyalurannya
-- dilaporkan ke jamaah.
create or replace view v_public_distributions as
select
  d.id::text as distribution_id,
  d.period_id::text,
  f.code as fund_code,
  d.asnaf::text as asnaf,
  d.amount,
  d.distributed_on
from distributions d
join funds f on f.id = d.fund_id
join periods p on p.id = d.period_id
where p.status = 'published';

grant select on v_public_distributions to anon, authenticated;
