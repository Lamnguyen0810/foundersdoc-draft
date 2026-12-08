-- ============================================================================
-- 155 · FD Sign links: someone signs once first (0353, Lam, 8 Dec 2026). Run after 154.
--
-- Lam: "I create it but Rachel will open the link to sign first, then others will sign".
-- A link can wait for one person (e.g. the Director) to sign it once, on their own FD Sign
-- request, before anyone else can use it:
--
--   first_mode 'invite'   waiting for them to sign; the public link says it isn't ready yet
--   first_email           who signs first
--   first_envelope_id     their FD Sign request (sign_envelopes); once it is completed their
--                         signature (drawn: signer_png, or their typed name) goes on every copy
--                         and first_mode becomes 'once'
--
-- Nothing changes for links already made, or for requests already sent or being signed.
-- Safe to run twice.
-- ============================================================================

alter table public.sign_links drop constraint if exists sign_links_first_mode_check;
alter table public.sign_links add constraint sign_links_first_mode_check check (first_mode in ('none', 'already', 'once', 'invite'));
alter table public.sign_links add column if not exists first_email       text;
alter table public.sign_links add column if not exists first_envelope_id uuid;

do $$ begin
  raise notice 'OK    FD Sign links: sign first ready · waiting: %', (select count(*) from public.sign_links where first_mode = 'invite');
end $$;
