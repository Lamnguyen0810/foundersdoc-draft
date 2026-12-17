-- 0410: removes what 169_fd_sign_word_handoff.sql added (the FD Sign Word add-in was dropped: users
-- only upload on the website). Deletes any files left in the private bucket, the bucket, then the table.
-- Safe to run more than once.
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    delete from storage.objects where bucket_id = 'sign-handoffs';
    delete from storage.buckets where id = 'sign-handoffs';
  end if;
end $$;
drop table if exists public.sign_handoffs;
