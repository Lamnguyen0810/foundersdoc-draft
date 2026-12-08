-- ============================================================================
-- 154 · FD Sign links for everyone (0349, Lam, 8 Dec 2026). Run after 153.
--
-- 153 made signing links for Founders Doc only, with Founders Doc always signing
-- first. Now any FD Sign account can make links, and the person who makes one
-- chooses how they sign:
--
--   owner_id / owner_email / owner_name   whose link it is (null = a Founders Doc link)
--   from_fd       the requests show as from Founders Doc (only Founders Doc admins can choose it)
--   first_mode    'none'    only the person using the link signs
--                 'already' the sender's signature is already on the uploaded document
--                 'once'    the sender signs once now; it is put on every copy (as before)
--   signer_png    the sender's drawn signature for 'once' (null = their typed name)
--
-- Existing links keep working exactly as before: owner null, from Founders Doc,
-- 'once' when they have a Founders Doc signer, else 'none'. Nothing changes for
-- requests already sent or being signed. Safe to run twice.
-- ============================================================================

alter table public.sign_links add column if not exists owner_id    uuid;
alter table public.sign_links add column if not exists owner_email text;
alter table public.sign_links add column if not exists owner_name  text;
alter table public.sign_links add column if not exists from_fd     boolean not null default true;
alter table public.sign_links add column if not exists first_mode  text not null default 'once';
alter table public.sign_links add column if not exists signer_png  bytea;

alter table public.sign_links drop constraint if exists sign_links_first_mode_check;
alter table public.sign_links add constraint sign_links_first_mode_check check (first_mode in ('none', 'already', 'once'));

-- links from 153 with no Founders Doc signer: nobody signs first
update public.sign_links set first_mode = 'none' where fd_name is null and first_mode = 'once';

create index if not exists sign_links_owner on public.sign_links (owner_id, updated_at desc);

do $$ begin
  raise notice 'OK    FD Sign links for everyone · links: % · owned by an account: %',
    (select count(*) from public.sign_links),
    (select count(*) from public.sign_links where owner_id is not null);
end $$;
