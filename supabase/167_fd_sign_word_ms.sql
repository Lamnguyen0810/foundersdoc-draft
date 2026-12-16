-- 0405 v2: exact Word copies in FD Sign through one Founders Doc Microsoft 365 account.
-- One row: which account is connected, its sign-in kept encrypted (never readable from the browser),
-- and the last error. Only the server (secret key) reads or writes it: RLS on, no policies.
create table if not exists public.sign_word_ms (
  id smallint primary key default 1 check (id = 1),
  account text,
  token_enc text,
  error text,
  updated_at timestamptz not null default now()
);
alter table public.sign_word_ms enable row level security;
revoke all on public.sign_word_ms from anon, authenticated;
