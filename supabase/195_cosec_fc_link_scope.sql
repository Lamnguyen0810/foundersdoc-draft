-- 195_cosec_fc_link_scope.sql
-- 0439: a fact-check link can be for one client only. cosec_fc_links.client holds that client's name exactly as
-- in cosec_fc_questions.client (e.g. 'Antikythera'); such a link sees, answers and opens files for that client's
-- questions only. A link with no client (all links made so far) sees every client, as before.
-- Safe to run twice.

alter table public.cosec_fc_links add column if not exists client text check (client is null or length(client) between 1 and 80);
