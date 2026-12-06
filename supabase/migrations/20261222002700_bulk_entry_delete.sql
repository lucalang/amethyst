-- Bulk library actions: delete several entries at once. Each entry becomes its own item in
-- Recently deleted (restorable one by one, or all together with Undo), all in one transaction.

create function public.trash_entries(p_entry_ids uuid[])
returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_entry uuid;
  v_trash uuid[] := '{}';
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if cardinality(p_entry_ids) > 500 then
    raise exception 'Delete at most 500 entries at a time.' using errcode = '22023';
  end if;
  -- Ids that are gone already (or not the caller's) are skipped; trash_entry re-checks ownership.
  for v_entry in
    select e.id from public.entries e where e.user_id = v_user and e.id = any(p_entry_ids) order by e.created_at, e.id
  loop
    v_trash := v_trash || public.trash_entry(v_entry);
  end loop;
  return v_trash;
end;
$$;

revoke all on function public.trash_entries(uuid[]) from public, anon;
grant execute on function public.trash_entries(uuid[]) to authenticated;
