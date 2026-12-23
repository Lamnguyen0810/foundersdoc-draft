-- 193_cosec_senders.sql
-- 0433: sending Cosec emails from the dashboard, after approval, from the firm's own mailbox.
--
-- cosec_senders: who an email goes out as. One row per firm (a "sender profile"): its name, logo, subject tag,
--   sign-off, the mailbox it sends from, who is copied, where the "for approval" preview goes and who may
--   approve. Nothing in the code is fixed to one firm: a firm that later uses the dashboard gets its own row,
--   and a client's file can name the profile its emails use (cosec_companies.data.senderId).
--   The connected mailbox's Microsoft token is kept only encrypted (COSEC_TOKEN_KEY, on Vercel).
-- cosec_outbox: each email waiting for approval, and what happened to it (sent, cancelled or failed), by whom.
--
-- Everything goes through the server's secret key: RLS is on with no policies, so the browser reaches nothing.
-- Safe to run twice. The first profile below starts with the emails' details as they were before 0433;
-- it has no approvers, so nothing can be sent from the dashboard until approvers are added on the
-- Sending email page and the mailbox is connected there.

create table if not exists public.cosec_senders (
  id                text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  brand             text not null check (char_length(brand) between 1 and 80),
  tag               text not null check (char_length(tag) between 1 and 24),
  badge             text not null check (char_length(badge) between 1 and 30),
  sign_off          text not null check (char_length(sign_off) between 1 and 80),
  website           text check (website ~ '^https://'),
  logo_url          text check (logo_url ~ '^https://'),
  button_url        text check (button_url ~ '^https://'),
  from_address      text not null check (from_address ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  reply_to          text check (reply_to ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  cc                text[] not null default '{}' check (cardinality(cc) <= 6),
  preview_to        text[] not null default '{}' check (cardinality(preview_to) <= 6),
  approvers         text[] not null default '{}' check (cardinality(approvers) <= 10),
  mail_provider     text check (mail_provider in ('microsoft')),
  mail_address      text,
  mail_token_enc    text,
  mail_connected_at timestamptz,
  mail_error        text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  updated_by        text
);

alter table public.cosec_senders enable row level security;
revoke all on public.cosec_senders from anon, authenticated;

insert into public.cosec_senders (id, brand, tag, badge, sign_off, website, logo_url, button_url, from_address, reply_to, cc, preview_to, approvers)
values ('founders-doc', 'Founders Doc', 'FD', 'FD COSEC', 'Founders Doc', 'https://foundersdoc.com',
        'https://foundersdoc.com/email/hitpay-esop/fd-logo.png', 'https://foundersdoc.com/email/hitpay-esop/button.png',
        'fd.documents@foundersdoc.com', 'fd.cosec@foundersdoc.com',
        array['administrator@foundersdoc.com', 'fd.cosec@foundersdoc.com'], array['administrator@foundersdoc.com'], '{}')
on conflict (id) do nothing;

create table if not exists public.cosec_outbox (
  id           uuid primary key,
  sender_id    text not null references public.cosec_senders (id) on update cascade,
  slug         text not null references public.cosec_companies (slug) on update cascade on delete cascade,
  kind         text not null check (kind in ('agm-method')),
  fye          date not null,
  to_addr      text[] not null check (cardinality(to_addr) between 1 and 6),
  cc           text[] not null default '{}',
  reply_to     text,
  subject      text not null check (char_length(subject) <= 300),
  html         text not null,
  text_body    text not null default '',
  link_hash    text check (link_hash ~ '^[0-9a-f]{64}$'),
  status       text not null default 'pending' check (status in ('pending', 'sent', 'cancelled', 'failed')),
  requested_by text not null,
  requested_at timestamptz not null default now(),
  decided_by   text,
  decided_at   timestamptz,
  error        text
);

create index if not exists cosec_outbox_slug on public.cosec_outbox (slug, fye, requested_at desc);

alter table public.cosec_outbox enable row level security;
revoke all on public.cosec_outbox from anon, authenticated;
