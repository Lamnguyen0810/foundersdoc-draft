-- ============================================================================
-- 151 · ESOP dashboard: organise the documents (0338, Lam, 4 Dec 2026)
--
-- The document tabs (ESOP rules, Resolutions, Letters of Grant, Option
-- certificates, All documents) get folders in folders, move, rename, and
-- delete with "Recently deleted" (restore any time).
--
--   esop_folders              a tab's folders (section = the tab), nested by parent_id
--   esop_documents.folder_id  where a file sits (null = the tab's top level)
--   esop_documents_deleted    deleted files, kept whole (doc) so they can be restored;
--                             the stored file stays in the bucket until "Delete forever"
--   esop_companies.file_delete  who may delete files (Settings):
--                             'fd' Founders Doc only (default) · 'admins' the company's Admins
--                             · 'editors' Admins and Editors. View only never.
--                             Certificates signed through FD Sign: Founders Doc only, always.
--
-- Safe for signing in progress: FD Sign still files a signed certificate as a new row
-- (no folder = the tab's top level). Nothing here changes esop_certificates, the
-- vestings or the sign_* tables. Safe to run twice. Run after 150.
-- ============================================================================

-- 1. Who may delete (Settings) --------------------------------------------------------
alter table public.esop_companies add column if not exists file_delete text not null default 'fd';
alter table public.esop_companies drop constraint if exists esop_companies_file_delete_check;
alter table public.esop_companies add constraint esop_companies_file_delete_check check (file_delete in ('fd', 'admins', 'editors'));

create or replace function public.esop_set_file_delete(p_company uuid, p_who text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.esop_can_manage(p_company), false) then raise exception 'not allowed'; end if;
  if p_who not in ('fd', 'admins', 'editors') then raise exception 'bad choice'; end if;
  update public.esop_companies set file_delete = p_who where id = p_company;
end $$;
revoke all on function public.esop_set_file_delete(uuid, text) from public;
grant execute on function public.esop_set_file_delete(uuid, text) to authenticated;

-- may this login delete this file? (FD Sign's signed certificates: Founders Doc only)
create or replace function public.esop_can_delete_file(p_company uuid, p_uploaded_by text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or (
        coalesce(p_uploaded_by, '') <> 'FD Sign'
        and coalesce((
          select case c.file_delete
                   when 'editors' then public.esop_can_edit(c.id)
                   when 'admins' then public.esop_can_manage(c.id)
                   else false
                 end
            from public.esop_companies c where c.id = p_company
        ), false)
      )
$$;
revoke all on function public.esop_can_delete_file(uuid, text) from public;
grant execute on function public.esop_can_delete_file(uuid, text) to authenticated;

-- 2. Folders ---------------------------------------------------------------------------
create table if not exists public.esop_folders (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.esop_companies (id) on delete cascade,
  section     text not null check (section in ('letter_of_grant', 'certificate', 'esop_rules', 'resolution', 'all')),
  parent_id   uuid references public.esop_folders (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 80),
  created_by  text,
  created_at  timestamptz not null default now()
);
create index if not exists esop_folders_company on public.esop_folders (company_id, section);

-- a folder's parent is in the same company and tab
create or replace function public.esop_folders_check()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.name := trim(new.name);
  if new.parent_id is not null and not exists (
    select 1 from public.esop_folders p where p.id = new.parent_id and p.company_id = new.company_id and p.section = new.section
  ) then raise exception 'folder in another tab'; end if;
  if new.parent_id = new.id then raise exception 'folder in itself'; end if;
  return new;
end $$;
drop trigger if exists esop_folders_check on public.esop_folders;
create trigger esop_folders_check before insert or update on public.esop_folders for each row execute function public.esop_folders_check();

alter table public.esop_folders enable row level security;
drop policy if exists "esop folders: read" on public.esop_folders;
create policy "esop folders: read" on public.esop_folders for select to authenticated using (public.esop_can(company_id));
drop policy if exists "esop folders: add" on public.esop_folders;
create policy "esop folders: add" on public.esop_folders for insert to authenticated with check (public.esop_can_edit(company_id));
drop policy if exists "esop folders: edit" on public.esop_folders;
create policy "esop folders: edit" on public.esop_folders for update to authenticated using (public.esop_can_edit(company_id)) with check (public.esop_can_edit(company_id));
drop policy if exists "esop folders: remove" on public.esop_folders;
create policy "esop folders: remove" on public.esop_folders for delete to authenticated using (public.esop_can_edit(company_id));
grant select, insert, update, delete on public.esop_folders to authenticated;

-- 3. Where a file sits, and its name: the only two things a login may change on a file --
alter table public.esop_documents add column if not exists folder_id uuid references public.esop_folders (id) on delete set null;

create or replace function public.esop_documents_folder_check()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.folder_id is not null and not exists (
    select 1 from public.esop_folders f
     where f.id = new.folder_id and f.company_id = new.company_id
       and f.section = case when new.kind in ('letter_of_grant', 'certificate', 'esop_rules', 'resolution') then new.kind else 'all' end
  ) then raise exception 'folder in another tab'; end if;
  return new;
end $$;
drop trigger if exists esop_documents_folder_check on public.esop_documents;
create trigger esop_documents_folder_check before insert or update of folder_id on public.esop_documents for each row execute function public.esop_documents_folder_check();

drop policy if exists "esop documents: organise" on public.esop_documents;
create policy "esop documents: organise" on public.esop_documents
  for update to authenticated using (public.esop_can_edit(company_id)) with check (public.esop_can_edit(company_id));
grant update (folder_id, file_name) on public.esop_documents to authenticated;

-- 4. Recently deleted ------------------------------------------------------------------------
create table if not exists public.esop_documents_deleted (
  id          uuid primary key,
  company_id  uuid not null references public.esop_companies (id) on delete cascade,
  holder_id   uuid,
  kind        text not null,
  file_name   text not null,
  path        text,
  doc         jsonb not null,
  deleted_at  timestamptz not null default now(),
  deleted_by  text
);
create index if not exists esop_documents_deleted_company on public.esop_documents_deleted (company_id, deleted_at desc);
alter table public.esop_documents_deleted enable row level security;
drop policy if exists "esop deleted: read" on public.esop_documents_deleted;
create policy "esop deleted: read" on public.esop_documents_deleted for select to authenticated using (public.esop_can(company_id));
drop policy if exists "esop deleted: forever" on public.esop_documents_deleted;
create policy "esop deleted: forever" on public.esop_documents_deleted for delete to authenticated using (public.is_admin());
grant select, delete on public.esop_documents_deleted to authenticated;

-- move files to Recently deleted (each one checked: who may delete, FD Sign's certificates)
create or replace function public.esop_trash_files(p_ids uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare
  d public.esop_documents;
  n int := 0;
begin
  if coalesce(array_length(p_ids, 1), 0) > 500 then raise exception 'too many files'; end if;
  for d in select * from public.esop_documents where id = any(p_ids) loop
    if not public.esop_can_delete_file(d.company_id, d.uploaded_by) then
      raise exception 'not allowed: %', d.file_name;
    end if;
    insert into public.esop_documents_deleted (id, company_id, holder_id, kind, file_name, path, doc, deleted_by)
    values (d.id, d.company_id, d.holder_id, d.kind, d.file_name, d.path, to_jsonb(d), lower(coalesce(auth.jwt() ->> 'email', '')))
    on conflict (id) do update set doc = excluded.doc, deleted_at = now(), deleted_by = excluded.deleted_by;
    delete from public.esop_documents where id = d.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- put them back (same id, so FD Sign's link to a filed certificate still works);
-- a folder deleted since then = the tab's top level
create or replace function public.esop_restore_files(p_ids uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare
  t public.esop_documents_deleted;
  r public.esop_documents;
  n int := 0;
begin
  for t in select * from public.esop_documents_deleted where id = any(p_ids) loop
    if not coalesce(public.esop_can_edit(t.company_id), false) then raise exception 'not allowed'; end if;
    r := jsonb_populate_record(null::public.esop_documents, t.doc);
    if r.folder_id is not null and not exists (select 1 from public.esop_folders f where f.id = r.folder_id) then
      r.folder_id := null;
    end if;
    insert into public.esop_documents select r.*;
    delete from public.esop_documents_deleted where id = t.id;
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.esop_trash_files(uuid[]), public.esop_restore_files(uuid[]) from public;
grant execute on function public.esop_trash_files(uuid[]), public.esop_restore_files(uuid[]) to authenticated;

do $$ begin
  raise notice 'OK    ESOP file organiser ready · folders: % · in Recently deleted: % · delete setting: %',
    (select count(*) from public.esop_folders),
    (select count(*) from public.esop_documents_deleted),
    (select string_agg(slug || '=' || file_delete, ', ') from public.esop_companies);
end $$;
