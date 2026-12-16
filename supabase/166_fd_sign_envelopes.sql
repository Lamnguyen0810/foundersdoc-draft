-- 166_fd_sign_envelopes.sql (patch 0399)
-- FD Sign is paid per envelope (Rachel, 16 Dec 2026: S$1.80 an envelope). Each top-up bought through
-- Stripe is one row, written ONLY by the Stripe webhook (service role). A sender may read their own rows.
-- Envelopes never expire: what a sender may send = the free week's requests + every envelope bought.
-- Safe to run twice.

create table if not exists public.sign_envelope_purchases (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  envelopes     integer not null check (envelopes > 0 and envelopes <= 1000),
  amount_cents  integer check (amount_cents is null or amount_cents >= 0),
  stripe_ref    text not null unique,
  created_at    timestamptz not null default now()
);
create index if not exists sign_envelope_purchases_user on public.sign_envelope_purchases (user_id);

alter table public.sign_envelope_purchases enable row level security;

drop policy if exists "envelopes: read own" on public.sign_envelope_purchases;
create policy "envelopes: read own" on public.sign_envelope_purchases
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "envelopes: admins read" on public.sign_envelope_purchases;
create policy "envelopes: admins read" on public.sign_envelope_purchases
  for select to authenticated using (public.is_admin());

-- no insert / update / delete policy: only the webhook (service role) writes, so nobody can give themselves envelopes.

do $$ begin
  raise notice 'OK    sign_envelope_purchases ready (% rows).', (select count(*) from public.sign_envelope_purchases);
end $$;
