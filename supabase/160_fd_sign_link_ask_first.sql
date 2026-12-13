-- ============================================================================
-- 160: FD Sign links: ask who they are before showing the document
-- ============================================================================
-- (Rachel, 11 Dec 2026: "Not me. Wonder who that is".) A signing link is one
-- public link that can be passed to many people, so whoever opens it has no
-- name. A link can now ask for the visitor's name and email before the
-- document can be viewed; Slack then says who opened it.
--
-- One switch per link, OFF for every link until someone turns it on
-- (Signing links → Edit → Details). Nothing changes for links in use.
--
-- Safe to run twice. Run after 155. No client data here.
-- ============================================================================

alter table public.sign_links
  add column if not exists ask_first boolean not null default false;

do $$
begin
  raise notice 'OK    sign_links.ask_first is ready. % of % links ask who first.',
    (select count(*) from public.sign_links where ask_first),
    (select count(*) from public.sign_links);
end $$;
