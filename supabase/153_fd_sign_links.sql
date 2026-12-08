-- ============================================================================
-- 153 · FD Sign links: our own PowerForms, set up from the FD Sign dashboard
--      (0348, Lam, 8 Dec 2026)
--
-- One row per link (foundersdoc.com/sign/form/<slug>): the document, where the
-- boxes go, and whether Founders Doc signs once for the link. Anyone with the
-- link fills in their details and signs their own copy; each copy is a normal
-- FD Sign request (sign_envelopes, created_by = 'FD Sign link: <slug>').
--
--   fields   [{ position: 1 = the client, 2 = Founders Doc (signed once),
--               kind, page, x, y, w, h, label?, required?, fill?: 'company' | 'email' }]
--   fd_name  who signs for Founders Doc (null = Founders Doc does not sign)
--
-- Server only (needs SUPABASE_SECRET_KEY, like the other sign_ tables): no one
-- reads it from the browser. Changes nothing in sign_envelopes, sign_signers or
-- sign_events, so requests already sent or being signed are not touched.
-- Safe to run twice.
-- ============================================================================

create table if not exists public.sign_links (
  slug           text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$'),
  title          text not null check (length(title) between 1 and 200),
  heading        text not null check (length(heading) between 1 and 120),
  intro          text check (intro is null or length(intro) <= 600),
  role           text not null default 'Client' check (length(role) between 1 and 80),
  ask_company    boolean not null default true,
  original       bytea not null,
  file_name      text not null default 'document.pdf',
  page_count     int,
  fields         jsonb not null default '[]'::jsonb,
  fd_name        text check (fd_name is null or length(fd_name) between 1 and 120),
  fd_title       text check (fd_title is null or length(fd_title) <= 80),
  cc             text[] not null default '{}',
  slack_channel  text,
  active         boolean not null default true,
  created_by     text,
  created_at     timestamptz not null default now(),
  updated_by     text,
  updated_at     timestamptz not null default now()
);

alter table public.sign_links enable row level security;
revoke all on public.sign_links from anon, authenticated;

-- for counting each link's requests on the dashboard
create index if not exists sign_envelopes_created_by on public.sign_envelopes (created_by, created_at desc);

do $$ begin
  raise notice 'OK    FD Sign links ready · links: %', (select count(*) from public.sign_links);
end $$;
