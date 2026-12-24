-- 196_cosec_downloads.sql
-- 0442 (Rachel, 24 Dec 2026: "view only with a full preview. then if they want to download ... we can charge them
-- like 2 dollars"). A client's own login may preview any document on its dashboard for free; downloading a document
-- costs S$2, paid once per document per company (anyone at the company may download it again afterwards).
-- Paid on Stripe's own page; this table keeps what was paid. Written by the server only.
-- Founders Doc admins may read it; clients cannot read or change it. Safe to run twice.

create table if not exists public.cosec_downloads (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.cosec_companies (id) on delete cascade,
  path           text not null check (length(path) between 3 and 400),
  email          text check (email is null or (email = lower(email) and email like '%@%')),
  stripe_session text not null unique check (stripe_session like 'cs_%'),
  amount_cents   integer check (amount_cents is null or amount_cents >= 0),
  currency       text not null default 'sgd',
  status         text not null default 'pending' check (status in ('pending', 'paid')),
  created_at     timestamptz not null default now(),
  paid_at        timestamptz
);

create index if not exists cosec_downloads_company_path on public.cosec_downloads (company_id, path) where status = 'paid';

alter table public.cosec_downloads enable row level security;
revoke all on public.cosec_downloads from anon, authenticated;
grant select on public.cosec_downloads to authenticated;

drop policy if exists "cosec downloads: admins read" on public.cosec_downloads;
create policy "cosec downloads: admins read" on public.cosec_downloads
  for select to authenticated using (public.is_admin());

do $$ begin
  raise notice 'OK    cosec_downloads ready (% paid so far).', (select count(*) from public.cosec_downloads where status = 'paid');
end $$;
