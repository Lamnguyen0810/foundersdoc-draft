-- 174_cosec_kyc.sql (0412): the locked KYC section of each Cosec dashboard.
-- Huddle of 15 Dec 2026: "KYC documents to be stored on the dashboard. Locked: only people with special access
-- can open them, as they hold personal data." Passports, NRICs, proof of address, registers of controllers,
-- consents to act and anything else carrying ID numbers or dates of birth go here, never in Documents.
--   * cosec_kyc_access: who has the special access (Founders Doc admins named here; nobody else).
--   * cosec_kyc: each file (a name, a kind and whose it is; never an ID number) and where it is kept.
--   * cosec_kyc_log: every time someone adds, opens or deletes one.
-- Only the server (secret key) reads or writes these: RLS on, no policies. The files sit in a private bucket
-- with no storage policies either, so a signed-in client can never reach them. Safe to run more than once.

create table if not exists public.cosec_kyc_access (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text,
  granted_by text,
  granted_at timestamptz not null default now()
);

create table if not exists public.cosec_kyc (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.cosec_companies(id) on delete cascade,
  name       text not null check (length(name) between 1 and 200),
  kind       text not null default 'other' check (kind in ('id', 'address', 'register', 'consent', 'agreement', 'corporate', 'other')),
  person     text check (person is null or length(person) <= 160),
  path       text not null unique,
  size       integer,
  added_by   text,
  added_at   timestamptz not null default now()
);
create index if not exists cosec_kyc_company on public.cosec_kyc (company_id, added_at desc);

create table if not exists public.cosec_kyc_log (
  id         bigserial primary key,
  company_id uuid references public.cosec_companies(id) on delete cascade,
  kyc_id     uuid,
  file_name  text,
  user_email text,
  action     text not null check (action in ('add', 'view', 'delete')),
  at         timestamptz not null default now()
);
create index if not exists cosec_kyc_log_company on public.cosec_kyc_log (company_id, at desc);

alter table public.cosec_kyc_access enable row level security;
alter table public.cosec_kyc enable row level security;
alter table public.cosec_kyc_log enable row level security;
revoke all on public.cosec_kyc_access, public.cosec_kyc, public.cosec_kyc_log from anon, authenticated;

do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('cosec-kyc', 'cosec-kyc', false, 26214400, array['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/webp',
      'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

-- Who gets the special access is decided by Founders Doc's management. Give it by the email the person signs in to
-- foundersdoc.com with (they must already be a Founders Doc admin):
--   insert into public.cosec_kyc_access (user_id, email, granted_by)
--   select id, email, 'Founders Doc' from auth.users where lower(email) = lower('name@foundersdoc.com')
--   on conflict (user_id) do nothing;
-- To take it away:  delete from public.cosec_kyc_access where lower(email) = lower('name@foundersdoc.com');
