-- ============================================================================
-- 156 — The advisor agreement
--
-- A fourteenth assembled document, set up like the joint venture agreement
-- (103):
--
--   1. The document type: slug 'advisor', engine 'assembly', with its own
--      screen (Advisor.tsx) and its own link
--      (/draft?type=advisoragreement). The wording is the FD Lite advisor
--      agreement master (010425), built into src/lib/advisor, with Founders
--      Doc's own wording for the Complex terms the master does not have
--      (marked FD in Admin → AI files → Questions → Advisor Agreement).
--      Basic, Standard or Complex (the level slider); the company's side or
--      the advisor's (the usual answers lean to the user's side); Singapore
--      law. FD AI reviews the answers for points for the lawyer.
--   2. Its folder in AI files: "Advisor Agreements", for a playbook.
--   3. Slack calls it "Advisor Agreement". It posts to the default draft
--      channel until a channel is added (see the end of this file).
--
-- One credit per agreement; a red flag (an answer that cannot be used, or
-- the same name on both sides) stops the draft, refunds the credit and
-- Slack hears. Test accounts (096) stay quiet as for every document.
--
-- Safe to run twice. Run after 155.
-- ============================================================================

-- 1. The document type --------------------------------------------------------
insert into public.doc_types (slug, label, description, fields, system_prompt, examples, engine, is_active)
values (
  'advisor',
  'Advisor Agreement',
  'An agreement between a company and an advisor (an individual) under Singapore law: the advisor''s role (project advisor, consultant, key advisor or board advisor), the services, time commitment, fees, and confidentiality. Basic, Standard or Complex: Basic has the role, the services, a cash fee, expenses and how it ends; Standard adds subcontracting, the time commitment, competitors, ownership of IP, and options with vesting; Complex adds a board seat, disclosure of interests and other jobs, performance, promotion and investor introductions, and shares with a call option and good and bad leaver prices (Schedule 1). Assembled from the FD Lite master; FD AI flags points for the lawyer.',
  '[]'::jsonb,
  'Assembled from Founders Doc''s advisor agreement wording (FD Lite master 010425). The AI only flags points for the lawyer (upload the playbook under Playbook → Advisor Agreement).',
  '[]'::jsonb,
  'assembly',
  true
)
on conflict (slug) do update
  set label       = excluded.label,
      description = excluded.description,
      engine      = 'assembly',
      is_active   = true,
      updated_at  = now();

-- 2. Its folder ----------------------------------------------------------------
insert into public.ai_folders (name) values ('Advisor Agreements') on conflict (name) do nothing;

-- 3. Slack's name for it --------------------------------------------------------
create or replace function public.doc_short_name(p_slug text)
returns text
language sql
immutable
as $$
  select case p_slug
    when 'nda'        then 'NDA'
    when 'term'       then 'Term Sheet'
    when 'employment' then 'Employment Contract'
    when 'contractor' then 'Contractor Agreement'
    when 'cofounder'  then 'Co-Founder Agreement'
    when 'sha'        then 'Shareholders Agreement'
    when 'spa'        then 'SPA'
    when 'ssa'        then 'SSA'
    when 'ia'         then 'Investment Agreement'
    when 'services'   then 'Services Agreement'
    when 'loan'       then 'Loan Agreement'
    when 'cln'        then 'Convertible Loan Agreement'
    when 'ipaa'       then 'IP Assignment Agreement'
    when 'jva'        then 'Joint Venture Agreement'
    when 'advisor'    then 'Advisor Agreement'
    else initcap(replace(coalesce(p_slug, 'document'), '_', ' '))
  end;
$$;

-- Its own Slack channel, when there is one: put its ID in and run this too.
-- insert into public.slack_channels (slug, channel_id, channel_name)
-- values ('advisor', '<channel ID>', '#fdai-draft-advisor')
-- on conflict (slug) do update
--   set channel_id = excluded.channel_id, channel_name = excluded.channel_name, updated_at = now();

-- ────────────────────────────────────────────────────────────── the check
do $$
begin
  raise notice 'OK    Advisor Agreement is live in the catalogue (%), posting to %.',
    (select case when is_active then 'active' else 'NOT active' end from public.doc_types where slug = 'advisor'),
    public.draft_channel_name('advisor');
end $$;
