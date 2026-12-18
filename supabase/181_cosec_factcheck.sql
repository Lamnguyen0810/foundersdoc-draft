-- 181_cosec_factcheck.sql
-- 0413: the Cosec fact-check page (/cosec/fact-check/<secret link>). Questions the team could not prove from the
-- records, answered through private links (like FD Sign's signing links): no sign-in, and only someone holding a
-- link can open the page. Only a SHA-256 of each link's secret is kept; a link is switched off with revoked_at.
-- The questions themselves are client data, so they are loaded by a separate SQL file, never kept in the repo.
-- Everything goes through the server's secret key: RLS is on with no policies, so the browser reaches nothing.
-- Safe to run twice.

create table if not exists public.cosec_fc_links (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  label      text not null check (length(label) between 1 and 80),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table if not exists public.cosec_fc_questions (
  id      text primary key check (id ~ '^[a-z0-9-]{3,120}$'),
  client  text not null,
  company text,
  slug    text,
  kind    text not null check (kind in ('q', 'f', 'a')),
  num     text,
  area    text not null default '',
  due     text,
  found   text not null default '',
  ask     text not null default '',
  docs    jsonb not null default '[]'::jsonb,
  info    boolean not null default false,
  sort    integer not null default 0
);

create table if not exists public.cosec_fc_answers (
  question_id text primary key references public.cosec_fc_questions (id) on delete cascade,
  answer      text not null default '' check (length(answer) <= 100000),
  pick        text check (pick in ('Done', 'Not done yet', 'Not required', 'Don''t know')),
  done_on     date,
  filed_by    text check (length(filed_by) <= 300),
  files       jsonb not null default '[]'::jsonb,
  answered_by text,
  updated_at  timestamptz not null default now()
);

alter table public.cosec_fc_links enable row level security;
alter table public.cosec_fc_questions enable row level security;
alter table public.cosec_fc_answers enable row level security;
revoke all on public.cosec_fc_links, public.cosec_fc_questions, public.cosec_fc_answers from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit)
values ('cosec-factcheck', 'cosec-factcheck', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

-- Links are made by the questions file (one per person, e.g. 'Rachel', 'Lam'); it prints each link once.
-- To switch a link off:  update public.cosec_fc_links set revoked_at = now() where label = 'Rachel';
