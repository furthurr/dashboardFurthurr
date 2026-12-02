-- Run in disposable PostgreSQL after bootstrap or after the incremental migration.
begin;
insert into auth.users(id, email) values
  ('a1000000-0000-4000-8000-000000000001', 'thumb-uploader@example.test'),
  ('a1000000-0000-4000-8000-000000000002', 'thumb-member@example.test'),
  ('a1000000-0000-4000-8000-000000000003', 'thumb-outsider@example.test');
update public.profiles set role = 'usuario', is_active = true where id in (
  'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000003'
);
insert into public.boards(id, name) values ('a2000000-0000-4000-8000-000000000001', 'Thumbnail probe');
insert into public.board_members(board_id, profile_id) values
  ('a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001'),
  ('a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002');
insert into public.tasks(id, board_id, title, status, priority, created_by, position) values
  ('a3000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001',
   'Thumbnail task', 'finalizadas', 'normal', 'a1000000-0000-4000-8000-000000000001', 0);
insert into public.task_attachments(id, task_id, uploaded_by, file_name, file_url, file_size, mime_type)
select attachment_id, 'a3000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', name,
  'https://fixture.invalid/storage/v1/object/public/task-attachments/a3000000-0000-4000-8000-000000000001/' || name, 12000, mime
from (values
  ('a4000000-0000-4000-8000-000000000001'::uuid, 'foto.png', 'image/png'),
  ('a4000000-0000-4000-8000-000000000002'::uuid, 'foto2.png', 'image/png'),
  ('a4000000-0000-4000-8000-000000000003'::uuid, 'documento.pdf', 'application/pdf')
) as files(attachment_id, name, mime);
select set_config('fixture.thumbnail', encode(convert_to('RIFF0000WEBP012345', 'UTF8'), 'base64'), true);

select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
insert into public.task_attachment_thumbnails values ('a4000000-0000-4000-8000-000000000001', current_setting('fixture.thumbnail'));
do $$ begin
  begin
    insert into public.task_attachment_thumbnails values ('a4000000-0000-4000-8000-000000000002', repeat('A', 81924));
    raise exception 'Oversized derived image accepted';
  exception when check_violation then null; end;
  begin
    insert into public.task_attachment_thumbnails values ('a4000000-0000-4000-8000-000000000002', repeat('A', 24));
    raise exception 'Non-WebP payload accepted';
  exception when check_violation then null; end;
  begin
    insert into public.task_attachment_thumbnails values ('a4000000-0000-4000-8000-000000000003', current_setting('fixture.thumbnail'));
    raise exception 'Thumbnail accepted for non-image attachment';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from public.task_attachment_thumbnails) <> 1 then raise exception 'Board member must see thumbnail'; end if;
  begin
    insert into public.task_attachment_thumbnails values ('a4000000-0000-4000-8000-000000000002', current_setting('fixture.thumbnail'));
    raise exception 'Board member wrote thumbnail for another uploader';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
do $$ begin
  if exists(select 1 from public.task_attachment_thumbnails) then raise exception 'Thumbnail leaked across boards'; end if;
end $$;
reset role;
update public.profiles set role = 'admin' where id = 'a1000000-0000-4000-8000-000000000001';
update public.boards set is_active = false where id = 'a2000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.task_attachment_thumbnails) <> 1 then raise exception 'Read-only board must remain readable for admin'; end if;
  begin
    insert into public.task_attachment_thumbnails values ('a4000000-0000-4000-8000-000000000002', current_setting('fixture.thumbnail'));
    raise exception 'Thumbnail accepted in read-only board';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ begin
  if has_table_privilege('anon', 'public.task_attachment_thumbnails', 'SELECT')
     or has_table_privilege('mcp_identity', 'public.task_attachment_thumbnails', 'SELECT')
     or has_table_privilege('authenticated', 'public.task_attachment_thumbnails', 'UPDATE')
     or has_table_privilege('authenticated', 'public.task_attachment_thumbnails', 'DELETE')
  then raise exception 'Unexpected derived table privileges'; end if;
end $$;
update public.boards set is_active = true where id = 'a2000000-0000-4000-8000-000000000001';
set local role authenticated;
insert into public.task_attachment_thumbnails values ('a4000000-0000-4000-8000-000000000002', current_setting('fixture.thumbnail'));
delete from public.task_attachments where id = 'a4000000-0000-4000-8000-000000000001';
reset role;
do $$ begin
  if (select count(*) from public.task_attachment_thumbnails) <> 1 then raise exception 'Attachment cascade failed'; end if;
end $$;
set local role authenticated;
delete from public.tasks where id = 'a3000000-0000-4000-8000-000000000001';
reset role;
do $$ begin
  if exists(select 1 from public.task_attachment_thumbnails) then raise exception 'Task cascade failed'; end if;
end $$;
rollback;
