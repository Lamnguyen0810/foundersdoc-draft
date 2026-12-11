-- ============================================================================
-- 158: Cosec dashboard: the client's emails and the files that came with them
-- ============================================================================
-- (Rachel, 11 Dec 2026.) Every email with a cosec client can be put on the
-- client's dashboard, with each attachment kept as a document.
--
--   cosec_emails    one row per email (text only; no HTML is stored)
--   cosec_blocked   names, addresses or domains whose emails must NEVER go
--                   on the dashboard. An email they SENT cannot be saved at
--                   all; an email that copies or quotes them is saved for
--                   the team only and LOCKED: it can never be shown to a
--                   client. The database enforces both, not just the app.
--   cosec-files     a private storage bucket for the attachments
--
-- Who sees what: Founders Doc admins see and change everything. A client
-- member sees only emails marked for the client, and no files yet (client
-- login is still off; file access is opened in a later step, on purpose).
--
-- Safe to run twice. Run after 157. No client data and no names here: the
-- blocked list is added separately.
-- ============================================================================

create table if not exists public.cosec_blocked (
  pattern   text primary key check (length(trim(pattern)) >= 3 and pattern = lower(trim(pattern))),
  added_at  timestamptz not null default now()
);

create table if not exists public.cosec_emails (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.cosec_companies (id) on delete cascade,
  message_id   text not null,
  sent_at      timestamptz not null,
  subject      text not null default '',
  from_name    text,
  from_email   text not null,
  to_list      jsonb not null default '[]'::jsonb,
  cc_list      jsonb not null default '[]'::jsonb,
  body         text not null default '' check (length(body) <= 200000),
  attachments  jsonb not null default '[]'::jsonb,
  visibility   text not null default 'team' check (visibility in ('client', 'team')),
  locked       boolean not null default false,
  reason       text,
  created_at   timestamptz not null default now(),
  unique (company_id, message_id),
  -- a locked email can never be shown to the client
  constraint cosec_emails_locked_stays_team check (not (locked and visibility = 'client'))
);
create index if not exists cosec_emails_company_sent on public.cosec_emails (company_id, sent_at desc);

-- The blocked list, enforced where it cannot be forgotten: in the database.
create or replace function public.cosec_emails_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hit text;
begin
  select b.pattern into v_hit from public.cosec_blocked b
   where position(b.pattern in lower(coalesce(new.from_name, '') || ' ' || new.from_email)) > 0
   limit 1;
  if v_hit is not null then
    raise exception 'this sender is blocked: the email cannot go on the dashboard' using errcode = '42501';
  end if;

  select b.pattern into v_hit from public.cosec_blocked b
   where position(b.pattern in lower(new.to_list::text || ' ' || new.cc_list::text || ' ' || new.subject || ' ' || new.body)) > 0
   limit 1;
  if v_hit is not null then
    new.locked := true;
    new.visibility := 'team';
    new.reason := coalesce(new.reason, 'A blocked party is on this email or quoted in it: team only, always.');
  elsif tg_op = 'UPDATE' and old.locked then
    -- once locked, always locked
    new.locked := true;
    new.visibility := 'team';
  end if;
  return new;
end $$;
drop trigger if exists cosec_emails_guard on public.cosec_emails;
create trigger cosec_emails_guard before insert or update on public.cosec_emails
  for each row execute function public.cosec_emails_guard();

alter table public.cosec_emails  enable row level security;
alter table public.cosec_blocked enable row level security;

drop policy if exists "cosec emails: admins" on public.cosec_emails;
create policy "cosec emails: admins" on public.cosec_emails
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "cosec emails: client reads its own" on public.cosec_emails;
create policy "cosec emails: client reads its own" on public.cosec_emails
  for select to authenticated using (visibility = 'client' and not locked and public.cosec_can(company_id));

drop policy if exists "cosec blocked: admins" on public.cosec_blocked;
create policy "cosec blocked: admins" on public.cosec_blocked
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('cosec-files', 'cosec-files', false, 26214400)
    on conflict (id) do update set public = false, file_size_limit = 26214400;

    drop policy if exists "cosec-files: admins read" on storage.objects;
    create policy "cosec-files: admins read" on storage.objects
      for select to authenticated using (bucket_id = 'cosec-files' and public.is_admin());
    drop policy if exists "cosec-files: admins upload" on storage.objects;
    create policy "cosec-files: admins upload" on storage.objects
      for insert to authenticated with check (bucket_id = 'cosec-files' and public.is_admin());
    drop policy if exists "cosec-files: admins remove" on storage.objects;
    create policy "cosec-files: admins remove" on storage.objects
      for delete to authenticated using (bucket_id = 'cosec-files' and public.is_admin());

    raise notice 'OK    private bucket cosec-files is ready (25 MB a file, admins only)';
  else
    raise notice 'NOTE  no storage schema here, so the bucket was skipped (expected outside Supabase)';
  end if;
  raise notice 'OK    cosec_emails (%) and cosec_blocked (%) ready.', (select count(*) from public.cosec_emails), (select count(*) from public.cosec_blocked);
end $$;
