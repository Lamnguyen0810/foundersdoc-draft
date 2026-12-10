-- ============================================================================
-- 157 — Cosec dashboard (0364)
--
-- One file per company Founders Doc is company secretary for, at
-- /cosec/<slug>. The first: Clout Kitchen's ESOP company.
--
--   cosec_companies  the company: name, UEN, FYE, registered office, and its
--                    lists in `data` (officers, shareholders, filings done,
--                    documents, invoices, retainer, history). The page works
--                    out the deadlines from the FYE (lib/cosec/deadlines.ts).
--   cosec_members    who else may open a company's file (the client's own
--                    login), by email. Nobody is added here yet: the first
--                    version is for the Founders Doc team.
--
-- Who sees what: Founders Doc admins (is_admin()) see and change every file;
-- a member sees only their own company's file and changes nothing. Nothing in
-- `data` is private to the team: a member can read the whole row.
--
-- Safe to run twice. Run after 156. No client data here: each client's file
-- is added separately.
-- ============================================================================

create table if not exists public.cosec_companies (
  id                 uuid primary key default gen_random_uuid(),
  slug               text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name               text not null check (length(name) between 1 and 160),
  uen                text,
  incorporated       date,
  company_type       text,
  registered_office  text,
  fye                text not null check (fye ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),
  status             text default 'Live',
  tag                text,
  data               jsonb not null default '{}'::jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table if not exists public.cosec_members (
  company_id  uuid not null references public.cosec_companies (id) on delete cascade,
  email       text not null check (email = lower(email) and email like '%@%'),
  added_at    timestamptz not null default now(),
  primary key (company_id, email)
);

create or replace function public.cosec_can(p_company uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin()
      or exists (
        select 1 from public.cosec_members m
        where m.company_id = p_company
          and m.email = lower(coalesce(auth.jwt() ->> 'email', ''))
      );
$$;
revoke all on function public.cosec_can(uuid) from public;
grant execute on function public.cosec_can(uuid) to authenticated;

create or replace function public.cosec_touch()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists cosec_companies_touch on public.cosec_companies;
create trigger cosec_companies_touch before update on public.cosec_companies
  for each row execute function public.cosec_touch();

alter table public.cosec_companies enable row level security;
alter table public.cosec_members   enable row level security;

drop policy if exists "cosec companies: read" on public.cosec_companies;
create policy "cosec companies: read" on public.cosec_companies
  for select to authenticated using (public.cosec_can(id));
drop policy if exists "cosec companies: admins write" on public.cosec_companies;
create policy "cosec companies: admins write" on public.cosec_companies
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "cosec members: admins" on public.cosec_members;
create policy "cosec members: admins" on public.cosec_members
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "cosec members: see own" on public.cosec_members;
create policy "cosec members: see own" on public.cosec_members
  for select to authenticated using (email = lower(coalesce(auth.jwt() ->> 'email', '')));

do $$
begin
  raise notice 'OK    cosec_companies (%) and cosec_members ready.', (select count(*) from public.cosec_companies);
end $$;
