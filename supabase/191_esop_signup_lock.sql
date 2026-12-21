-- 191_esop_signup_lock.sql   (0419; Rachel, 21 Dec 2026: sign-up for FD ESOP starts with "Contact Founders Doc")
--
-- New ESOP dashboards are made by the Founders Doc team only, like Cosec's sign-up (159). Before this, anyone
-- signed in could make up to 3 at /esop. Existing dashboards, their people and their access are not touched.
--
--   esop_config                  the one switch (self_signup, off)
--   esop_signup_open()           anyone may ask whether it is open
--   esop_create_company()        the same as 123, plus: refused unless an admin, or the switch is on
--
-- To open self sign-up again later:   update public.esop_config set self_signup = true;
-- To close it again:                  update public.esop_config set self_signup = false;
-- Safe to run twice.

create table if not exists public.esop_config (
  id           boolean primary key default true check (id),
  self_signup  boolean not null default false,
  updated_at   timestamptz not null default now()
);
insert into public.esop_config (id) values (true) on conflict (id) do nothing;
alter table public.esop_config enable row level security;
drop policy if exists "esop config: admins" on public.esop_config;
create policy "esop config: admins" on public.esop_config
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.esop_signup_open()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select self_signup from public.esop_config where id), false);
$$;
revoke all on function public.esop_signup_open() from public;
grant execute on function public.esop_signup_open() to anon, authenticated;

create or replace function public.esop_create_company(p_name text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_name text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_base text;
  v_slug text;
  v_id uuid;
  n int := 1;
begin
  if v_email = '' then raise exception 'sign in'; end if;
  /* 0419: only the Founders Doc team makes new dashboards while self sign-up is closed */
  if not public.is_admin() and not public.esop_signup_open() then raise exception 'closed'; end if;
  if length(v_name) < 2 or length(v_name) > 80 then raise exception 'bad name'; end if;
  if (select count(*) from public.esop_companies where created_by = v_email) >= 3 and not public.is_admin() then
    raise exception 'limit';
  end if;
  v_base := trim(both '-' from left(regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'), 36));
  if length(v_base) < 2 then v_base := 'company'; end if;
  v_slug := v_base;
  while exists (select 1 from public.esop_companies where slug = v_slug) or v_slug in ('hitpay', 'new', 'settings', 'demo', 'admin') loop
    n := n + 1;
    v_slug := v_base || '-' || n;
  end loop;
  insert into public.esop_companies (slug, name, plan, self_serve, created_by, alert_days)
  values (v_slug, v_name, 'free', true, v_email, '{7,0}')
  returning id into v_id;
  insert into public.esop_members (company_id, email, role, approves, alerts) values (v_id, v_email, 'ceo', true, true);
  return v_slug;
end $$;
revoke all on function public.esop_create_company(text) from public;
grant execute on function public.esop_create_company(text) to authenticated;

do $$ begin
  raise notice 'OK    ESOP self sign-up is %  · % dashboard(s) untouched',
    case when public.esop_signup_open() then 'OPEN' else 'CLOSED (Founders Doc team only)' end,
    (select count(*) from public.esop_companies);
end $$;
