-- 192_cosec_agm_method.sql
-- 0429: "How will the AGM be held?" (Rachel, 23 Dec 2026). The team reviews the constitution, then emails the
-- client or cosec a private link (/cosec/agm/<secret>) with only the ways the constitution allows (at most 3).
-- Whoever holds the link presses one; for a physical meeting they add the venue, date and time. The answer is
-- written to the company's file (cosec_companies.data.agmPlans) by the server.
-- Only a SHA-256 of each link's secret is kept. A link is switched off with revoked_at, and stops working
-- 60 days after it was made. Everything goes through the server's secret key: RLS is on with no policies,
-- so the browser reaches nothing. Safe to run twice.

create table if not exists public.cosec_agm_links (
  token_hash  text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  slug        text not null references public.cosec_companies (slug) on update cascade on delete cascade,
  fye         date not null,
  ways        text[] not null check (cardinality(ways) between 1 and 3 and ways <@ array['physical', 'virtual', 'written']::text[]),
  created_by  text,
  created_at  timestamptz not null default now(),
  answered_at timestamptz,
  revoked_at  timestamptz
);

create index if not exists cosec_agm_links_slug on public.cosec_agm_links (slug, fye);

alter table public.cosec_agm_links enable row level security;
revoke all on public.cosec_agm_links from anon, authenticated;

-- To switch off every link for a company's year:
--   update public.cosec_agm_links set revoked_at = now() where slug = '<slug>' and fye = '2026-06-30';
