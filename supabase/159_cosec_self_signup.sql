-- ============================================================================
-- 159: Cosec dashboard: anyone can sign up and get their own dashboard
-- ============================================================================
-- (Rachel, 11 Dec 2026.) A member of the public creates an account and then
-- their own company dashboard, without speaking to anyone. Everything is set
-- up here and stays LOCKED until it is approved:
--
--   update public.cosec_config set self_signup = true;    -- to open
--   update public.cosec_config set self_signup = false;   -- to close again
--
-- While it is locked, only a Founders Doc admin can try the sign-up page.
--
--   cosec_companies.managed_by   'fd'   Founders Doc keeps the file (as today)
--                                'self' made by the owner, who keeps it
--   cosec_companies.owner_id     the account that made a 'self' dashboard
--   cosec_config                 the one switch
--   cosec_start(...)             the only way a non-admin can make a dashboard:
--                                one per account, and only while it is open
--
-- Who sees what: unchanged for Founders Doc clients (admins change, members
-- read). The owner of a 'self' dashboard reads and changes that one file and
-- nothing else. They cannot change its address, its owner, its status or its
-- invoices, and cannot turn it into a Founders Doc client: the database
-- keeps those as they were.
--
-- Safe to run twice. Run after 158. No client data here.
-- ============================================================================

alter table public.cosec_companies add column if not exists managed_by text not null default 'fd';
alter table public.cosec_companies add column if not exists owner_id uuid;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cosec_companies_managed_by_check') then
    alter table public.cosec_companies add constraint cosec_companies_managed_by_check check (managed_by in ('fd', 'self'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cosec_companies_self_has_owner') then
    alter table public.cosec_companies add constraint cosec_companies_self_has_owner check (managed_by = 'fd' or owner_id is not null);
  end if;
end $$;
create index if not exists cosec_companies_owner on public.cosec_companies (owner_id) where owner_id is not null;

create table if not exists public.cosec_config (
  id           boolean primary key default true check (id),
  self_signup  boolean not null default false,
  updated_at   timestamptz not null default now()
);
insert into public.cosec_config (id) values (true) on conflict (id) do nothing;
alter table public.cosec_config enable row level security;
drop policy if exists "cosec config: admins" on public.cosec_config;
create policy "cosec config: admins" on public.cosec_config
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Is public sign-up open? (Anyone may ask; only an admin may change it.)
create or replace function public.cosec_signup_open()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select self_signup from public.cosec_config where id), false);
$$;
revoke all on function public.cosec_signup_open() from public;
grant execute on function public.cosec_signup_open() to anon, authenticated;

-- Make my own dashboard. One per account; only while sign-up is open (an
-- admin may always try it). Returns the new page address (slug).
create or replace function public.cosec_start(
  p_name          text,
  p_fye           text,
  p_uen           text default null,
  p_incorporated  date default null,
  p_company_type  text default null,
  p_office        text default null,
  p_data          jsonb default '{}'::jsonb
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_admin boolean := public.is_admin();
  v_base  text;
  v_slug  text;
  v_id    uuid;
  v_data  jsonb := coalesce(p_data, '{}'::jsonb);
begin
  if v_uid is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if not (v_admin or public.cosec_signup_open()) then
    raise exception 'sign-up is not open yet' using errcode = '42501';
  end if;
  if not v_admin and exists (select 1 from public.cosec_companies where owner_id = v_uid and managed_by = 'self') then
    raise exception 'this account already has a dashboard' using errcode = '23505';
  end if;
  if length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'the company name is missing' using errcode = '22023';
  end if;
  if jsonb_typeof(v_data) <> 'object' or length(v_data::text) > 200000 then
    raise exception 'the file is too large' using errcode = '22023';
  end if;
  -- Invoices, the retainer and the email settings are Founders Doc's to set.
  v_data := v_data - 'invoices' - 'retainer' - 'clientEmails' - 'esopCard';

  v_base := trim(both '-' from left(regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', '-', 'g'), 30));
  if length(v_base) < 2 then v_base := 'company'; end if;
  for i in 1..6 loop
    v_slug := trim(both '-' from v_base) || '-' || substr(md5(gen_random_uuid()::text), 1, 5);
    begin
      insert into public.cosec_companies (slug, name, uen, incorporated, company_type, registered_office, fye, status, data, managed_by, owner_id)
      values (v_slug, left(trim(p_name), 160), nullif(left(trim(coalesce(p_uen, '')), 20), ''), p_incorporated,
              nullif(left(trim(coalesce(p_company_type, '')), 160), ''), nullif(left(trim(coalesce(p_office, '')), 300), ''),
              p_fye, 'Live', v_data, 'self', v_uid)
      returning id into v_id;
      exit;
    exception when unique_violation then
      v_id := null;
    end;
  end loop;
  if v_id is null then
    raise exception 'could not make the page address, try again' using errcode = '40001';
  end if;
  -- The owner is also a member, so they can still read the file if Founders
  -- Doc later takes it on as a client (managed_by = 'fd').
  if v_email like '%@%' then
    insert into public.cosec_members (company_id, email) values (v_id, v_email) on conflict do nothing;
  end if;
  return v_slug;
end $$;
revoke all on function public.cosec_start(text, text, text, date, text, text, jsonb) from public;
grant execute on function public.cosec_start(text, text, text, date, text, text, jsonb) to authenticated;

-- What an owner may never change, kept as it was. Admins, and SQL run by
-- Founders Doc in the editor, are not held back.
create or replace function public.cosec_companies_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  new.slug       := old.slug;
  new.managed_by := old.managed_by;
  new.owner_id   := old.owner_id;
  new.status     := old.status;
  new.created_at := old.created_at;
  if length(new.data::text) > 600000 then
    raise exception 'the file is too large' using errcode = '22023';
  end if;
  new.data := (new.data - 'invoices' - 'retainer' - 'clientEmails' - 'esopCard')
              || jsonb_strip_nulls(jsonb_build_object(
                   'invoices', old.data -> 'invoices', 'retainer', old.data -> 'retainer',
                   'clientEmails', old.data -> 'clientEmails', 'esopCard', old.data -> 'esopCard'));
  return new;
end $$;
drop trigger if exists cosec_companies_guard on public.cosec_companies;
create trigger cosec_companies_guard before update on public.cosec_companies
  for each row execute function public.cosec_companies_guard();

drop policy if exists "cosec companies: owner reads own" on public.cosec_companies;
create policy "cosec companies: owner reads own" on public.cosec_companies
  for select to authenticated using (managed_by = 'self' and owner_id = auth.uid());
drop policy if exists "cosec companies: owner changes own" on public.cosec_companies;
create policy "cosec companies: owner changes own" on public.cosec_companies
  for update to authenticated
  using (managed_by = 'self' and owner_id = auth.uid())
  with check (managed_by = 'self' and owner_id = auth.uid());

-- Files: an owner may read and add files under their own dashboard's folder,
-- up to 100 files. (Founders Doc clients' files stay admins only, as in 158.)
create or replace function public.cosec_owns_slug(p_slug text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.cosec_companies c
                  where c.slug = p_slug and c.managed_by = 'self' and c.owner_id = auth.uid());
$$;
revoke all on function public.cosec_owns_slug(text) from public;
grant execute on function public.cosec_owns_slug(text) to authenticated;

do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    create or replace function public.cosec_file_room(p_slug text)
    returns boolean
    language plpgsql
    stable
    security definer
    set search_path = public
    as $f$
    begin
      return p_slug ~ '^[a-z0-9-]{2,40}$'
         and (select count(*) from storage.objects o where o.bucket_id = 'cosec-files' and o.name like p_slug || '/%') < 100;
    end $f$;
    revoke all on function public.cosec_file_room(text) from public;
    grant execute on function public.cosec_file_room(text) to authenticated;

    drop policy if exists "cosec-files: owners read" on storage.objects;
    create policy "cosec-files: owners read" on storage.objects
      for select to authenticated
      using (bucket_id = 'cosec-files' and public.cosec_owns_slug((storage.foldername(name))[1]));
    drop policy if exists "cosec-files: owners upload" on storage.objects;
    create policy "cosec-files: owners upload" on storage.objects
      for insert to authenticated
      with check (bucket_id = 'cosec-files' and public.cosec_owns_slug((storage.foldername(name))[1]) and public.cosec_file_room((storage.foldername(name))[1]));
    raise notice 'OK    owners can read and add files under their own dashboard (100 files each)';
  else
    raise notice 'NOTE  no storage schema here, so the file rules were skipped (expected outside Supabase)';
  end if;
  raise notice 'OK    public sign-up is set up and is % (% self-made dashboards so far).',
    case when public.cosec_signup_open() then 'OPEN' else 'LOCKED' end,
    (select count(*) from public.cosec_companies where managed_by = 'self');
end $$;
