-- 0409: FD Sign Word add-in. Word makes the PDF on the sender's computer and hands it to FD Sign
-- through a one-time code. The PDF waits in a private bucket for at most an hour (15 minutes to
-- claim), then is deleted. Only the server (secret key) reads or writes: RLS on, no policies.
-- Safe to run more than once.
create table if not exists public.sign_handoffs (
  code_hash text primary key,
  path text not null,
  name text not null,
  ip text,
  created_at timestamptz not null default now(),
  claimed_by uuid,
  claimed_at timestamptz
);
create index if not exists sign_handoffs_created on public.sign_handoffs (created_at);
create index if not exists sign_handoffs_ip on public.sign_handoffs (ip, created_at);
alter table public.sign_handoffs enable row level security;
revoke all on public.sign_handoffs from anon, authenticated;

do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('sign-handoffs', 'sign-handoffs', false, 10485760, array['application/pdf'])
    on conflict (id) do update
      set public = false, file_size_limit = 10485760, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;
