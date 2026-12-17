-- 0408: removes what 167_fd_sign_word_ms.sql added. Exact Word copies through Microsoft 365 were
-- switched off (our Microsoft plan, Email Essentials, has no OneDrive). This deletes the one row
-- that held the encrypted Microsoft sign-in, then the table itself. Safe to run more than once.
drop table if exists public.sign_word_ms;
