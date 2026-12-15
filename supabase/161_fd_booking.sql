-- ============================================================================
-- 161: FD Booking, our own call booking (in place of Calendly)
-- ============================================================================
-- (Rachel, 14 Dec 2026: "Lets do that then. If I recall Calendly is not cheap
-- too".) A visitor picks a call, picks a free time, gives their details, pays
-- by card on Stripe's own page and gets a confirmation email with a link to
-- reschedule or cancel. The team manages hours, days off and calls at
-- /admin/booking.
--
--   booking_types     the calls that can be booked (FD Consult 30/45/60 and
--                     FD Urgent Consult 15/30/60, as on the FD Menu), with
--                     length, price, notice and the gap kept after each call
--   booking_settings  one row: working hours, days off, how far ahead, who
--                     hosts, the video link, the Outlook connection
--   bookings          each booking: when, who, why, paid or not, its state
--
-- Who sees what: only Founders Doc admins (is_admin()) can read or change
-- these tables from the browser. The booking pages work through the server
-- (service role), which checks every time against the hours and the bookings
-- already made. booking_hold() takes a time only if nothing overlaps it, under
-- a lock, so two people can never book the same time.
--
-- Nothing changes for anyone until a page links to /book: the FD Menu and
-- FD Consult page still use Calendly. Safe to run twice. Run after 160.
-- No client data here.
-- ============================================================================

create table if not exists public.booking_types (
  id                 uuid primary key default gen_random_uuid(),
  slug               text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name               text not null check (length(name) between 1 and 80),
  grp                text not null default 'consult' check (grp in ('consult', 'urgent', 'other')),
  minutes            int  not null check (minutes between 5 and 480),
  price_cents        int  not null default 0 check (price_cents >= 0),
  currency           text not null default 'usd' check (currency ~ '^[a-z]{3}$'),
  queries            int,
  review             text,
  guidance           text,
  ideal              text,
  notice_hours       int  not null default 24 check (notice_hours between 0 and 720),
  buffer_minutes     int  not null default 15 check (buffer_minutes between 0 and 240),
  active             boolean not null default true,
  sort               int  not null default 0,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table if not exists public.booking_settings (
  id                 int primary key default 1 check (id = 1),
  -- {"1":[["09:00","18:00"]], …}: ISO weekday (1 = Monday) → open hours, Singapore time
  hours              jsonb not null default '{"1":[["09:00","18:00"]],"2":[["09:00","18:00"]],"3":[["09:00","18:00"]],"4":[["09:00","18:00"]],"5":[["09:00","18:00"]]}'::jsonb,
  days_off           date[] not null default '{}',
  days_ahead         int  not null default 30 check (days_ahead between 1 and 365),
  step_minutes       int  not null default 30 check (step_minutes in (15, 30, 60)),
  host_name          text not null default 'Founders Doc',
  notify_email       text,
  video              text not null default 'later' check (video in ('teams', 'link', 'later')),
  video_link         text,
  pay_first          boolean not null default true,
  reminder_hours     int[] not null default '{24,1}',
  ms_account         text,
  ms_token_enc       text,
  ms_error           text,
  updated_at         timestamptz not null default now()
);
insert into public.booking_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.bookings (
  id                 uuid primary key default gen_random_uuid(),
  type_id            uuid not null references public.booking_types (id),
  start_at           timestamptz not null,
  end_at             timestamptz not null check (end_at > start_at),
  -- the gap kept after the call, so the next one cannot start straight away
  busy_until         timestamptz not null,
  name               text not null check (length(name) between 1 and 120),
  email              text not null check (email = lower(email) and email like '%@%'),
  company            text,
  queries            text,
  status             text not null default 'held' check (status in ('held', 'confirmed', 'cancelled', 'expired')),
  hold_until         timestamptz,
  amount_cents       int  not null default 0,
  currency           text not null default 'usd',
  stripe_session     text unique,
  paid_at            timestamptz,
  refunded_at        timestamptz,
  join_url           text,
  ms_event_id        text,
  reminded           int[] not null default '{}',
  cancelled_at       timestamptz,
  cancelled_by       text,
  moved_from         timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists bookings_time on public.bookings (start_at) where status in ('held', 'confirmed');
create index if not exists bookings_email on public.bookings (email);

alter table public.booking_types    enable row level security;
alter table public.booking_settings enable row level security;
alter table public.bookings         enable row level security;

drop policy if exists booking_types_admin on public.booking_types;
create policy booking_types_admin on public.booking_types for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists booking_settings_admin on public.booking_settings;
create policy booking_settings_admin on public.booking_settings for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists bookings_admin on public.bookings;
create policy bookings_admin on public.bookings for all using (public.is_admin()) with check (public.is_admin());

/*
 * Take a time for a booking, or move a booking to a new time, only if nothing
 * else holds it. One lock for all bookings, so two requests for the same time
 * are answered one after the other. A hold that has run out does not count.
 * Returns the booking id, or null when the time is taken.
 */
create or replace function public.booking_hold(
  p_id uuid, p_type uuid, p_start timestamptz, p_end timestamptz, p_busy_until timestamptz,
  p_name text, p_email text, p_company text, p_queries text,
  p_status text, p_hold_until timestamptz, p_amount int, p_currency text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('fd-booking'));
  if exists (
    select 1 from public.bookings b
    where (p_id is null or b.id <> p_id)
      and (b.status = 'confirmed' or (b.status = 'held' and b.hold_until > now()))
      and b.start_at < p_busy_until
      and b.busy_until > p_start
  ) then
    return null;
  end if;
  if p_id is null then
    insert into public.bookings (type_id, start_at, end_at, busy_until, name, email, company, queries, status, hold_until, amount_cents, currency)
    values (p_type, p_start, p_end, p_busy_until, p_name, lower(p_email), p_company, p_queries, p_status, p_hold_until, p_amount, p_currency)
    returning id into v_id;
  else
    update public.bookings
       set moved_from = start_at, start_at = p_start, end_at = p_end, busy_until = p_busy_until,
           reminded = '{}', updated_at = now()
     where id = p_id and status = 'confirmed'
    returning id into v_id;
  end if;
  return v_id;
end $$;
revoke all on function public.booking_hold(uuid, uuid, timestamptz, timestamptz, timestamptz, text, text, text, text, text, timestamptz, int, text) from public;
revoke all on function public.booking_hold(uuid, uuid, timestamptz, timestamptz, timestamptz, text, text, text, text, text, timestamptz, int, text) from anon, authenticated;

-- The calls on the FD Menu, with its prices. Calls are only added once: a
-- price or length changed later at /admin/booking is kept.
insert into public.booking_types (slug, name, grp, minutes, price_cents, currency, queries, review, guidance, ideal, notice_hours, buffer_minutes, sort) values
  ('consult-30',  '30 min consult',        'consult', 30, 30000, 'usd', 3, 'Standard',    'Basic',    'quick clarifications', 24, 15, 10),
  ('consult-45',  '45 min consult',        'consult', 45, 38000, 'usd', 5, 'Complex',     'Moderate', 'detailed matters',     24, 15, 20),
  ('consult-60',  '60 min consult',        'consult', 60, 49300, 'usd', 8, 'Transaction', 'In-depth', 'complex matters',      24, 15, 30),
  ('urgent-15',   '15 min urgent consult', 'urgent',  15,  8000, 'usd', 3, 'Standard',    'Basic',    'quick clarifications',  2, 15, 40),
  ('urgent-30',   '30 min urgent consult', 'urgent',  30, 38000, 'usd', 5, 'Complex',     'Moderate', 'detailed matters',      2, 15, 50),
  ('urgent-60',   '60 min urgent consult', 'urgent',  60, 60000, 'usd', 8, 'Transaction', 'In-depth', 'complex matters',       2, 15, 60)
on conflict (slug) do nothing;

do $$
begin
  raise notice 'OK    FD Booking is ready: % calls, % bookings. Nothing links to /book yet.',
    (select count(*) from public.booking_types),
    (select count(*) from public.bookings);
end $$;
