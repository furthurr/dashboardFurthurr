begin;

create table public.task_attachment_thumbnails (
  attachment_id uuid primary key references public.task_attachments(id) on delete cascade,
  webp_base64 text not null,
  constraint task_attachment_thumbnail_webp check (
    case when length(webp_base64) between 24 and 81920 and length(webp_base64) % 4 = 0 then
      case when webp_base64 ~ '^[A-Za-z0-9+/]+={0,2}$' then
        substring(decode(webp_base64, 'base64') from 1 for 4) = '\x52494646'::bytea
        and substring(decode(webp_base64, 'base64') from 9 for 4) = '\x57454250'::bytea
      else false end
    else false end
  )
);

alter table public.task_attachment_thumbnails enable row level security;
revoke all on public.task_attachment_thumbnails from public, anon, authenticated, mcp_identity;
grant select, insert on public.task_attachment_thumbnails to authenticated;

create policy "Visible attachment thumbnails" on public.task_attachment_thumbnails
  for select to authenticated using (
    exists (select 1 from public.task_attachments a where a.id = attachment_id)
  );

-- Keep this release independent of the broader inactive-board rollout.
create function public.can_insert_task_thumbnail(p_attachment_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.task_attachments a
      join public.profiles p on p.id = a.uploaded_by
      join public.tasks t on t.id = a.task_id
      join public.boards b on b.id = t.board_id
      where a.id = p_attachment_id and a.uploaded_by = auth.uid()
        and p.is_active and p.role in ('admin', 'usuario')
        and a.mime_type in ('image/jpeg', 'image/png', 'image/webp')
        and b.is_active and public.can_access_task(t.id)
      for share of t, b;
  return found;
end;
$$;
revoke all on function public.can_insert_task_thumbnail(uuid) from public, anon, mcp_identity;
grant execute on function public.can_insert_task_thumbnail(uuid) to authenticated;

create policy "Upload thumbnail for own image in writable board" on public.task_attachment_thumbnails
  for insert to authenticated with check (public.can_insert_task_thumbnail(attachment_id));

notify pgrst, 'reload schema';
commit;
