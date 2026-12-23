-- 194_cosec_visits.sql
-- 0434 (Rachel, 23 Dec 2026: "configure the system so that we know when they access it").
-- When each client login opens its company's dashboard: the first time, the last time and how many visits
-- (a visit = an opening more than 30 minutes after the last). The team sees it under Settings -> Client access,
-- and Slack's cosec channel is told the first time a client opens their dashboard, and when they come back after
-- 6 hours or more without signing in again (a new sign-in is already announced).
-- Written by the server only. Founders Doc admins may read it; clients cannot read or change it. Safe to run twice.

create table if not exists public.cosec_visits (
  company_id uuid not null references public.cosec_companies (id) on delete cascade,
  email      text not null check (email = lower(email) and email like '%@%'),
  first_at   timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  visits     integer not null default 1 check (visits >= 1),
  primary key (company_id, email)
);

alter table public.cosec_visits enable row level security;
revoke all on public.cosec_visits from anon, authenticated;
grant select on public.cosec_visits to authenticated;

drop policy if exists "cosec visits: admins read" on public.cosec_visits;
create policy "cosec visits: admins read" on public.cosec_visits
  for select to authenticated using (public.is_admin());
