-- Recently deleted. Deleting a collection, entry, workspace file or folder, checklist task, label,
-- quick note, To Do task or To Do list keeps a snapshot here for 30 days so it can be restored as it
-- was. Snapshots are written and restored only by the functions below, which act on the caller's
-- own rows; owners can list their items (without the payload) and delete them for good.

create table public.deleted_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  kind text not null
    constraint deleted_items_kind_valid check (kind in ('collection', 'entry', 'node', 'checklist_item', 'label', 'quick_note', 'tasks', 'task_list')),
  title text not null
    constraint deleted_items_title_valid check (char_length(title) between 1 and 300),
  context jsonb not null default '{}'
    constraint deleted_items_context_object check (jsonb_typeof(context) = 'object'),
  payload jsonb not null
    constraint deleted_items_payload_object check (jsonb_typeof(payload) = 'object'),
  deleted_at timestamptz not null default now()
);
create index deleted_items_user_deleted on public.deleted_items (user_id, deleted_at desc);

alter table public.deleted_items enable row level security;
create policy owner_read on public.deleted_items for select to authenticated using ((select auth.uid()) = user_id);
create policy owner_purge on public.deleted_items for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.deleted_items from public, anon, authenticated;
-- The payload stays server-side; clients only see what the list needs.
grant select (id, user_id, kind, title, context, deleted_at), delete on public.deleted_items to authenticated;
grant all on public.deleted_items to service_role;

-- ---------------------------------------------------------------------------
-- Snapshots
-- ---------------------------------------------------------------------------

/** Store a snapshot; also drops expired items and keeps at most 500 per account. */
create function public._trash_put(p_user uuid, p_kind text, p_title text, p_context jsonb, p_payload jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_title text := left(btrim(regexp_replace(coalesce(p_title, ''), '[[:cntrl:]]+', ' ', 'g')), 300);
begin
  delete from public.deleted_items d where d.user_id = p_user and d.deleted_at < now() - interval '30 days';
  insert into public.deleted_items (user_id, kind, title, context, payload)
  values (p_user, p_kind, coalesce(nullif(v_title, ''), 'Untitled'), coalesce(p_context, '{}'::jsonb), p_payload)
  returning id into v_id;
  delete from public.deleted_items d
  where d.user_id = p_user
    and d.id in (select x.id from public.deleted_items x where x.user_id = p_user order by x.deleted_at desc, x.id offset 500);
  return v_id;
end;
$$;

/** Workspace rows of one entry (p_root null) or of one file/folder and everything inside it, parents first. */
create function public._trash_workspace(p_user uuid, p_entry uuid, p_root uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with recursive tree (id, depth) as (
    select n.id, 0
    from public.workspace_nodes n
    where n.user_id = p_user and n.entry_id = p_entry
      and case when p_root is null then n.parent_id is null else n.id = p_root end
    union all
    select n.id, t.depth + 1
    from public.workspace_nodes n
    join tree t on n.parent_id = t.id
    where n.user_id = p_user and n.entry_id = p_entry and t.depth < 64
  )
  select jsonb_build_object(
    'nodes', coalesce((
      select jsonb_agg(to_jsonb(n) - 'user_id' order by t.depth, n.created_at, n.id)
      from tree t join public.workspace_nodes n on n.user_id = p_user and n.id = t.id
    ), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(to_jsonb(i) - 'user_id')
      from public.workspace_checklist_items i
      where i.user_id = p_user and i.file_id in (select t.id from tree t)
    ), '[]'::jsonb),
    'steps', coalesce((
      select jsonb_agg(to_jsonb(s) - 'user_id')
      from public.workspace_checklist_steps s
      join public.workspace_checklist_items i on i.user_id = s.user_id and i.id = s.item_id
      where s.user_id = p_user and i.file_id in (select t.id from tree t)
    ), '[]'::jsonb)
  );
$$;

/** An entry with its workspace, labels (by name), pin, last visit, Home and profile placements and linked tasks. */
create function public._trash_entry_snapshot(p_user uuid, p_entry uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'entry', to_jsonb(e) - 'user_id',
    'labels', coalesce((
      select jsonb_agg(c.name order by c.name)
      from public.entry_categories ec
      join public.categories c on c.user_id = ec.user_id and c.id = ec.category_id
      where ec.user_id = p_user and ec.entry_id = e.id
    ), '[]'::jsonb),
    'pinnedAt', (select to_jsonb(p.pinned_at) from public.entry_pins p where p.user_id = p_user and p.entry_id = e.id),
    'visit', (select to_jsonb(v) - 'user_id' - 'entry_id' from public.entry_visits v where v.user_id = p_user and v.entry_id = e.id),
    'fan', (select to_jsonb(f) - 'user_id' from public.home_fan_items f where f.user_id = p_user and f.entry_id = e.id),
    'covers', coalesce((
      select jsonb_agg(to_jsonb(ci) - 'user_id')
      from public.collection_cover_items ci
      where ci.user_id = p_user and ci.entry_id = e.id
    ), '[]'::jsonb),
    'showcase', (select to_jsonb(s) - 'user_id' from public.profile_showcase_items s where s.user_id = p_user and s.entry_id = e.id),
    'linkedTasks', coalesce((select jsonb_agg(t.id) from public.tasks t where t.user_id = p_user and t.entry_id = e.id), '[]'::jsonb)
  ) || public._trash_workspace(p_user, e.id, null)
  from public.entries e
  where e.user_id = p_user and e.id = p_entry;
$$;

-- ---------------------------------------------------------------------------
-- Restoring rows
-- ---------------------------------------------------------------------------

/** Insert workspace rows from a snapshot. The root node (if any) can be placed under a new parent and name. */
create function public._restore_workspace(p_user uuid, p_entry uuid, p_snapshot jsonb, p_root uuid, p_root_parent uuid, p_root_name text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.workspace_nodes (
    id, user_id, entry_id, parent_id, kind, name, content, version, created_at, updated_at,
    include_in_cover_progress, markdown_tasks_total, markdown_tasks_checked
  )
  select n.id, p_user, p_entry,
         case when n.id = p_root then p_root_parent else n.parent_id end,
         n.kind,
         case when n.id = p_root then p_root_name else n.name end,
         coalesce(n.content, ''), coalesce(n.version, 1), coalesce(n.created_at, now()), coalesce(n.updated_at, now()),
         coalesce(n.include_in_cover_progress, n.kind = 'checklist'),
         coalesce(n.markdown_tasks_total, 0), coalesce(n.markdown_tasks_checked, 0)
  from jsonb_populate_recordset(null::public.workspace_nodes, coalesce(p_snapshot -> 'nodes', '[]'::jsonb)) with ordinality as n
  order by n.ordinality;

  insert into public.workspace_checklist_items (id, user_id, file_id, label, checked, position, created_at, updated_at, notes, starred, due_date)
  select i.id, p_user, i.file_id, i.label, coalesce(i.checked, false), coalesce(i.position, 0),
         coalesce(i.created_at, now()), coalesce(i.updated_at, now()), coalesce(i.notes, ''), coalesce(i.starred, false), i.due_date
  from jsonb_populate_recordset(null::public.workspace_checklist_items, coalesce(p_snapshot -> 'items', '[]'::jsonb)) i;

  insert into public.workspace_checklist_steps (id, user_id, item_id, label, checked, position, created_at, updated_at)
  select s.id, p_user, s.item_id, s.label, coalesce(s.checked, false), coalesce(s.position, 0), coalesce(s.created_at, now()), coalesce(s.updated_at, now())
  from jsonb_populate_recordset(null::public.workspace_checklist_steps, coalesce(p_snapshot -> 'steps', '[]'::jsonb)) s;
end;
$$;

/** Recreate an entry from its snapshot in p_collection. Placements whose slot is taken by now are skipped. */
create function public._restore_entry(p_user uuid, p_snapshot jsonb, p_collection uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.entries;
  v_labels text[];
  v_visit jsonb := p_snapshot -> 'visit';
  v_fan jsonb := p_snapshot -> 'fan';
  v_showcase jsonb := p_snapshot -> 'showcase';
  v_last_file uuid;
begin
  r := jsonb_populate_record(null::public.entries, p_snapshot -> 'entry');
  insert into public.entries (
    id, user_id, collection_id, kind, title, cover_url, banner_url, metadata, version, created_at, updated_at,
    platform, cover_shape, progress_label, slug, frame, workspace_theme, release_date
  ) values (
    r.id, p_user, p_collection, coalesce(r.kind, 'custom'), r.title, r.cover_url, r.banner_url, coalesce(r.metadata, '{}'::jsonb),
    coalesce(r.version, 1), coalesce(r.created_at, now()), coalesce(r.updated_at, now()),
    r.platform, coalesce(r.cover_shape, 'portrait'), r.progress_label, coalesce(r.slug, ''),
    case when public._cosmetic_allowed(p_user, r.frame, 'frame') then r.frame end,
    case when public._cosmetic_allowed(p_user, r.workspace_theme, 'theme') then r.workspace_theme end,
    r.release_date
  );

  -- Labels travel by name, like a move between collections.
  select coalesce(array_agg(distinct x), '{}') into v_labels
  from jsonb_array_elements_text(coalesce(p_snapshot -> 'labels', '[]'::jsonb)) x;
  if cardinality(v_labels) > 0 then
    insert into public.categories (user_id, name, collection_id)
    select p_user, x, p_collection from unnest(v_labels) x
    on conflict (user_id, collection_id, lower(name)) do nothing;
    insert into public.entry_categories (user_id, entry_id, category_id)
    select p_user, r.id, c.id
    from public.categories c
    where c.user_id = p_user and c.collection_id = p_collection and lower(c.name) in (select lower(x) from unnest(v_labels) x)
    on conflict do nothing;
  end if;

  perform public._restore_workspace(p_user, r.id, p_snapshot, null, null, null);

  if jsonb_typeof(p_snapshot -> 'pinnedAt') = 'string' then
    insert into public.entry_pins (user_id, entry_id, pinned_at)
    values (p_user, r.id, (p_snapshot ->> 'pinnedAt')::timestamptz)
    on conflict do nothing;
  end if;

  if jsonb_typeof(v_visit) = 'object' then
    select n.id into v_last_file from public.workspace_nodes n
    where n.user_id = p_user and n.entry_id = r.id and n.id = (v_visit ->> 'last_file_id')::uuid;
    insert into public.entry_visits (user_id, entry_id, last_file_id, visited_at)
    values (p_user, r.id, v_last_file, coalesce((v_visit ->> 'visited_at')::timestamptz, now()))
    on conflict do nothing;
  end if;

  if jsonb_typeof(v_fan) = 'object' then
    insert into public.home_fan_items (user_id, position, entry_id, image_shape)
    values (p_user, (v_fan ->> 'position')::smallint, r.id, coalesce(v_fan ->> 'image_shape', 'portrait'))
    on conflict do nothing;
  end if;

  insert into public.collection_cover_items (user_id, collection_id, position, entry_id, image_shape)
  select p_user, c.collection_id, c.position, r.id, coalesce(c.image_shape, 'portrait')
  from jsonb_populate_recordset(null::public.collection_cover_items, coalesce(p_snapshot -> 'covers', '[]'::jsonb)) c
  where c.collection_id = p_collection
  on conflict do nothing;

  if jsonb_typeof(v_showcase) = 'object' then
    insert into public.profile_showcase_items (user_id, position, entry_id, show_title)
    values (p_user, (v_showcase ->> 'position')::smallint, r.id, coalesce((v_showcase ->> 'show_title')::boolean, true))
    on conflict do nothing;
  end if;

  -- Tasks that pointed at the entry were unlinked by the delete; link the ones nobody relinked since.
  update public.tasks t set entry_id = r.id
  where t.user_id = p_user and t.entry_id is null
    and t.id in (select x::uuid from jsonb_array_elements_text(coalesce(p_snapshot -> 'linkedTasks', '[]'::jsonb)) x);

  return r.id;
end;
$$;

/** Insert To Do tasks and their steps from a snapshot; tasks whose list is gone go to p_list. */
create function public._restore_tasks(p_user uuid, p_snapshot jsonb, p_list uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.tasks (id, user_id, list_id, title, notes, notes_rev, important, due_date, my_day_on, completed_at, entry_id, position, created_at, updated_at)
  select t.id, p_user,
         case when exists (select 1 from public.task_lists l where l.user_id = p_user and l.id = t.list_id) then t.list_id else p_list end,
         t.title, coalesce(t.notes, ''), coalesce(t.notes_rev, 0), coalesce(t.important, false), t.due_date, t.my_day_on, t.completed_at,
         case when exists (select 1 from public.entries e where e.user_id = p_user and e.id = t.entry_id) then t.entry_id end,
         coalesce(t.position, 0), coalesce(t.created_at, now()), now()
  from jsonb_populate_recordset(null::public.tasks, coalesce(p_snapshot -> 'tasks', '[]'::jsonb)) t;

  -- updated_at = now() so other devices pull the rows again.
  insert into public.task_steps (id, user_id, task_id, title, completed, position, created_at, updated_at)
  select s.id, p_user, s.task_id, s.title, coalesce(s.completed, false), coalesce(s.position, 0), coalesce(s.created_at, now()), now()
  from jsonb_populate_recordset(null::public.task_steps, coalesce(p_snapshot -> 'steps', '[]'::jsonb)) s;

  -- Sync applies deletions after changes, so the tombstones must go or devices would drop the rows again.
  delete from public.task_deletions d
  where d.user_id = p_user
    and ((d.kind = 'task' and d.id in (select (x ->> 'id')::uuid from jsonb_array_elements(coalesce(p_snapshot -> 'tasks', '[]'::jsonb)) x))
      or (d.kind = 'step' and d.id in (select (x ->> 'id')::uuid from jsonb_array_elements(coalesce(p_snapshot -> 'steps', '[]'::jsonb)) x)));
end;
$$;

/** A name that is free among the given lower-cased names: "Name", then "Name (2)", "Name (3)", … */
create function public._trash_free_name(p_name text, p_max integer, p_taken text[])
returns text
language plpgsql immutable set search_path = '' as $$
declare
  v_candidate text := p_name;
  v_n integer := 1;
begin
  while lower(v_candidate) = any(p_taken) loop
    v_n := v_n + 1;
    v_candidate := rtrim(left(p_name, p_max - char_length(v_n::text) - 3)) || ' (' || v_n || ')';
  end loop;
  return v_candidate;
end;
$$;

revoke all on function public._trash_put(uuid, text, text, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public._trash_workspace(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public._trash_entry_snapshot(uuid, uuid) from public, anon, authenticated;
revoke all on function public._restore_workspace(uuid, uuid, jsonb, uuid, uuid, text) from public, anon, authenticated;
revoke all on function public._restore_entry(uuid, jsonb, uuid) from public, anon, authenticated;
revoke all on function public._restore_tasks(uuid, jsonb, uuid) from public, anon, authenticated;
revoke all on function public._trash_free_name(text, integer, text[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Deleting into Recently deleted (each returns the deleted item's id)
-- ---------------------------------------------------------------------------

create function public.trash_entry(p_entry_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_entry public.entries;
  v_trash uuid;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select * into v_entry from public.entries e where e.user_id = v_user and e.id = p_entry_id for update;
  if not found then
    raise exception 'Entry not found.' using errcode = 'P0002', hint = 'not_found';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('workspace:' || v_entry.id::text, 0));
  v_trash := public._trash_put(
    v_user, 'entry', v_entry.title,
    jsonb_build_object(
      'collectionId', v_entry.collection_id,
      'collectionName', (select c.name from public.collections c where c.user_id = v_user and c.id = v_entry.collection_id),
      'coverUrl', v_entry.cover_url,
      'coverShape', v_entry.cover_shape
    ),
    public._trash_entry_snapshot(v_user, v_entry.id)
  );
  delete from public.entries e where e.user_id = v_user and e.id = v_entry.id;
  return v_trash;
end;
$$;

/** Replaces delete_collection: `p_expected_entries` is the count the user confirmed. */
create function public.trash_collection(p_collection_id uuid, p_expected_entries integer)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_collection public.collections;
  v_count integer;
  v_trash uuid;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  -- Blocks concurrent inserts or moves into this collection until we commit.
  select * into v_collection from public.collections c where c.id = p_collection_id and c.user_id = v_user for update;
  if not found then
    raise exception 'Collection not found.' using errcode = 'P0002', hint = 'not_found';
  end if;
  select count(*)::integer into v_count from public.entries e where e.user_id = v_user and e.collection_id = p_collection_id;
  if v_count <> coalesce(p_expected_entries, -1) then
    raise exception 'This collection now has % %. Review it and confirm again.', v_count, case when v_count = 1 then 'entry' else 'entries' end
      using errcode = '22023';
  end if;

  v_trash := public._trash_put(
    v_user, 'collection', v_collection.name,
    jsonb_build_object('entries', v_count, 'icon', v_collection.icon, 'accent', v_collection.accent_color),
    jsonb_build_object(
      'collection', to_jsonb(v_collection) - 'user_id',
      'labels', coalesce((select jsonb_agg(to_jsonb(c) - 'user_id') from public.categories c where c.user_id = v_user and c.collection_id = p_collection_id), '[]'::jsonb),
      'savedFilters', coalesce((
        select jsonb_agg(to_jsonb(f) - 'user_id' order by f.position)
        from public.saved_library_filters f where f.user_id = v_user and f.collection_id = p_collection_id
      ), '[]'::jsonb),
      'covers', coalesce((
        select jsonb_agg(to_jsonb(ci) - 'user_id')
        from public.collection_cover_items ci where ci.user_id = v_user and ci.collection_id = p_collection_id
      ), '[]'::jsonb),
      'showcase', (select to_jsonb(s) - 'user_id' from public.profile_showcase_items s where s.user_id = v_user and s.collection_id = p_collection_id),
      'entries', coalesce((
        select jsonb_agg(public._trash_entry_snapshot(v_user, e.id) order by e.created_at, e.id)
        from public.entries e where e.user_id = v_user and e.collection_id = p_collection_id
      ), '[]'::jsonb)
    )
  );
  delete from public.entries e where e.user_id = v_user and e.collection_id = p_collection_id;
  delete from public.collections c where c.id = p_collection_id and c.user_id = v_user;
  return v_trash;
end;
$$;

create function public.trash_workspace_node(p_node_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_node public.workspace_nodes;
  v_payload jsonb;
  v_trash uuid;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select * into v_node from public.workspace_nodes n where n.user_id = v_user and n.id = p_node_id;
  if not found then
    raise exception 'File or folder not found.' using errcode = 'P0002', hint = 'not_found';
  end if;
  -- Same lock as structural edits, so the subtree can't change while it is copied.
  perform pg_advisory_xact_lock(hashtextextended('workspace:' || v_node.entry_id::text, 0));
  v_payload := public._trash_workspace(v_user, v_node.entry_id, v_node.id);
  v_trash := public._trash_put(
    v_user, 'node', v_node.name,
    jsonb_build_object(
      'nodeKind', v_node.kind,
      'entryId', v_node.entry_id,
      'entryTitle', (select e.title from public.entries e where e.user_id = v_user and e.id = v_node.entry_id),
      'parentName', (select p.name from public.workspace_nodes p where p.user_id = v_user and p.id = v_node.parent_id),
      'nodes', jsonb_array_length(v_payload -> 'nodes'),
      'items', jsonb_array_length(v_payload -> 'items')
    ),
    v_payload
  );
  delete from public.workspace_nodes n where n.user_id = v_user and n.id = v_node.id;
  return v_trash;
end;
$$;

create function public.trash_checklist_item(p_item_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_item public.workspace_checklist_items;
  v_file public.workspace_nodes;
  v_trash uuid;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select * into v_item from public.workspace_checklist_items i where i.user_id = v_user and i.id = p_item_id for update;
  if not found then
    raise exception 'Task not found.' using errcode = 'P0002', hint = 'not_found';
  end if;
  select * into v_file from public.workspace_nodes n where n.user_id = v_user and n.id = v_item.file_id;
  v_trash := public._trash_put(
    v_user, 'checklist_item', v_item.label,
    jsonb_build_object(
      'fileId', v_file.id,
      'fileName', v_file.name,
      'entryId', v_file.entry_id,
      'entryTitle', (select e.title from public.entries e where e.user_id = v_user and e.id = v_file.entry_id)
    ),
    jsonb_build_object(
      'items', jsonb_build_array(to_jsonb(v_item) - 'user_id'),
      'steps', coalesce((
        select jsonb_agg(to_jsonb(s) - 'user_id') from public.workspace_checklist_steps s where s.user_id = v_user and s.item_id = v_item.id
      ), '[]'::jsonb)
    )
  );
  delete from public.workspace_checklist_items i where i.user_id = v_user and i.id = v_item.id;
  return v_trash;
end;
$$;

create function public.trash_label(p_label_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_label public.categories;
  v_entries jsonb;
  v_trash uuid;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select * into v_label from public.categories c where c.user_id = v_user and c.id = p_label_id for update;
  if not found then
    raise exception 'Label not found.' using errcode = 'P0002', hint = 'not_found';
  end if;
  select coalesce(jsonb_agg(ec.entry_id), '[]'::jsonb) into v_entries
  from public.entry_categories ec where ec.user_id = v_user and ec.category_id = v_label.id;
  v_trash := public._trash_put(
    v_user, 'label', v_label.name,
    jsonb_build_object(
      'collectionId', v_label.collection_id,
      'collectionName', (select c.name from public.collections c where c.user_id = v_user and c.id = v_label.collection_id),
      'entries', jsonb_array_length(v_entries)
    ),
    jsonb_build_object('label', to_jsonb(v_label) - 'user_id', 'entries', v_entries)
  );
  delete from public.categories c where c.user_id = v_user and c.id = v_label.id;
  return v_trash;
end;
$$;

create function public.trash_quick_note(p_note_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_note public.quick_notes;
  v_trash uuid;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select * into v_note from public.quick_notes q where q.user_id = v_user and q.id = p_note_id for update;
  if not found then
    raise exception 'Note not found.' using errcode = 'P0002', hint = 'not_found';
  end if;
  v_trash := public._trash_put(
    v_user, 'quick_note', v_note.name,
    jsonb_build_object('characters', char_length(v_note.content)),
    jsonb_build_object('note', to_jsonb(v_note) - 'user_id')
  );
  delete from public.quick_notes q where q.user_id = v_user and q.id = v_note.id;
  return v_trash;
end;
$$;

/** Delete To Do tasks (one or many) as one item. Returns {trashId, deleted}; ids that are already gone are skipped. */
create function public.trash_tasks(p_task_ids uuid[])
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_ids uuid[];
  v_count integer;
  v_lists integer;
  v_list_id uuid;
  v_title text;
  v_trash uuid;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if cardinality(p_task_ids) > 5000 then
    raise exception 'Delete at most 5,000 tasks at a time.' using errcode = '22023';
  end if;
  select coalesce(array_agg(t.id order by t.position, t.id), '{}') into v_ids
  from (select t.id, t.position from public.tasks t where t.user_id = v_user and t.id = any(p_task_ids) for update) t;
  v_count := cardinality(v_ids);
  if v_count = 0 then
    return jsonb_build_object('trashId', null, 'deleted', '[]'::jsonb);
  end if;
  select count(distinct t.list_id)::integer, min(t.list_id::text)::uuid into v_lists, v_list_id
  from public.tasks t where t.user_id = v_user and t.id = any(v_ids);
  select case when v_count = 1 then t.title else v_count || ' tasks' end into v_title
  from public.tasks t where t.user_id = v_user and t.id = v_ids[1];

  v_trash := public._trash_put(
    v_user, 'tasks', v_title,
    jsonb_build_object(
      'count', v_count,
      'listId', case when v_lists = 1 then v_list_id end,
      'listName', case when v_lists = 1 then (select l.name from public.task_lists l where l.user_id = v_user and l.id = v_list_id) end,
      'lists', v_lists
    ),
    jsonb_build_object(
      'tasks', (select jsonb_agg(to_jsonb(t) - 'user_id' - 'has_notes') from public.tasks t where t.user_id = v_user and t.id = any(v_ids)),
      'steps', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from public.task_steps s where s.user_id = v_user and s.task_id = any(v_ids)), '[]'::jsonb)
    )
  );
  delete from public.tasks t where t.user_id = v_user and t.id = any(v_ids);
  return jsonb_build_object('trashId', v_trash, 'deleted', to_jsonb(v_ids));
end;
$$;

/** Replaces delete_task_list: `p_expected_tasks` is the count the user confirmed. */
create function public.trash_task_list(p_list_id uuid, p_expected_tasks integer)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_list public.task_lists;
  v_count integer;
  v_trash uuid;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select * into v_list from public.task_lists l where l.id = p_list_id and l.user_id = v_user for update;
  if not found then
    raise exception 'That list no longer exists.' using errcode = '22023';
  end if;
  select count(*)::integer into v_count from public.tasks t where t.user_id = v_user and t.list_id = p_list_id;
  if v_count <> p_expected_tasks then
    raise exception 'Tasks were added or removed on another device. Review the list and try again.' using errcode = '22023', hint = 'list_changed';
  end if;
  v_trash := public._trash_put(
    v_user, 'task_list', v_list.name,
    jsonb_build_object(
      'tasks', v_count,
      'icon', v_list.icon,
      'accent', v_list.accent_color,
      'groupName', (select g.name from public.task_groups g where g.user_id = v_user and g.id = v_list.group_id)
    ),
    jsonb_build_object(
      'list', to_jsonb(v_list) - 'user_id',
      'tasks', coalesce((select jsonb_agg(to_jsonb(t) - 'user_id' - 'has_notes') from public.tasks t where t.user_id = v_user and t.list_id = p_list_id), '[]'::jsonb),
      'steps', coalesce((
        select jsonb_agg(to_jsonb(s) - 'user_id')
        from public.task_steps s join public.tasks t on t.user_id = s.user_id and t.id = s.task_id
        where s.user_id = v_user and t.list_id = p_list_id
      ), '[]'::jsonb)
    )
  );
  delete from public.task_lists l where l.id = p_list_id and l.user_id = v_user;
  return v_trash;
end;
$$;

-- ---------------------------------------------------------------------------
-- Restoring
-- ---------------------------------------------------------------------------

/**
 * Restore one item and remove it from Recently deleted, all or nothing. `p_target` picks another
 * collection (entries) or list (tasks) when the original one is gone. Returns where it landed.
 */
create function public.restore_deleted_item(p_item_id uuid, p_target uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_item public.deleted_items;
  v_payload jsonb;
  v_id uuid;
  v_parent uuid;
  v_collection uuid;
  v_entry uuid;
  v_file uuid;
  v_name text;
  v_result jsonb;
  v_entry_snapshot jsonb;
  c public.collections;
  l public.categories;
  q public.quick_notes;
  tl public.task_lists;
  n public.workspace_nodes;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  delete from public.deleted_items d
  where d.id = p_item_id and d.user_id = v_user and d.deleted_at > now() - interval '30 days'
  returning * into v_item;
  if not found then
    raise exception 'This item is no longer in Recently deleted.' using errcode = 'P0002', hint = 'deleted_item_missing';
  end if;
  v_payload := v_item.payload;

  case v_item.kind
  when 'collection' then
    c := jsonb_populate_record(null::public.collections, v_payload -> 'collection');
    perform pg_advisory_xact_lock(hashtextextended('collections:' || v_user::text, 0));
    v_name := public._trash_free_name(c.name, 60, array(select lower(x.name) from public.collections x where x.user_id = v_user));
    insert into public.collections (
      id, user_id, name, legacy_slug, created_at, updated_at, position, description, icon, accent_color, banner_url,
      progress_label, default_template_id, slug, layout, identity
    ) values (
      c.id, v_user, v_name,
      case when not exists (select 1 from public.collections x where x.user_id = v_user and x.legacy_slug = c.legacy_slug) then c.legacy_slug end,
      coalesce(c.created_at, now()), now(), 0, coalesce(c.description, ''), c.icon, c.accent_color, c.banner_url, c.progress_label,
      case when exists (select 1 from public.workspace_templates t where t.user_id = v_user and t.id = c.default_template_id) then c.default_template_id end,
      coalesce(c.slug, ''), coalesce(c.layout, 'gallery'), coalesce(c.identity, '{}'::jsonb)
    );
    insert into public.categories (id, user_id, name, created_at, updated_at, kind, collection_id)
    select x.id, v_user, x.name, coalesce(x.created_at, now()), coalesce(x.updated_at, now()), x.kind, c.id
    from jsonb_populate_recordset(null::public.categories, coalesce(v_payload -> 'labels', '[]'::jsonb)) x
    on conflict do nothing;
    for v_entry_snapshot in select value from jsonb_array_elements(coalesce(v_payload -> 'entries', '[]'::jsonb)) loop
      perform public._restore_entry(v_user, v_entry_snapshot, c.id);
    end loop;
    insert into public.saved_library_filters (id, user_id, collection_id, name, query, status, sort, label_ids, created_at)
    select f.id, v_user, c.id, f.name, f.query, f.status, f.sort, f.label_ids, coalesce(f.created_at, now())
    from jsonb_populate_recordset(null::public.saved_library_filters, coalesce(v_payload -> 'savedFilters', '[]'::jsonb)) with ordinality as f
    order by f.ordinality
    on conflict do nothing;
    insert into public.collection_cover_items (user_id, collection_id, position, entry_id, image_url, image_shape)
    select v_user, c.id, x.position, x.entry_id, x.image_url, coalesce(x.image_shape, 'portrait')
    from jsonb_populate_recordset(null::public.collection_cover_items, coalesce(v_payload -> 'covers', '[]'::jsonb)) x
    where x.entry_id is null or exists (select 1 from public.entries e where e.user_id = v_user and e.id = x.entry_id)
    on conflict do nothing;
    if jsonb_typeof(v_payload -> 'showcase') = 'object' then
      insert into public.profile_showcase_items (user_id, position, collection_id, show_title)
      values (v_user, (v_payload -> 'showcase' ->> 'position')::smallint, c.id, coalesce((v_payload -> 'showcase' ->> 'show_title')::boolean, true))
      on conflict do nothing;
    end if;
    select jsonb_build_object('collectionId', x.id, 'collectionSlug', x.slug, 'renamed', x.name <> c.name, 'name', x.name)
    into v_result from public.collections x where x.user_id = v_user and x.id = c.id;

  when 'entry' then
    v_collection := coalesce(p_target, (v_payload -> 'entry' ->> 'collection_id')::uuid);
    -- Key share keeps the collection from being deleted until the entry is back.
    perform 1 from public.collections x where x.user_id = v_user and x.id = v_collection for key share;
    if not found then
      if p_target is not null then
        raise exception 'That collection no longer exists. Choose another one.' using errcode = 'P0002', hint = 'collection_missing';
      end if;
      raise exception 'Its collection “%” was deleted. Choose where to restore it.', coalesce(v_item.context ->> 'collectionName', 'Unknown')
        using errcode = 'P0002', hint = 'collection_missing';
    end if;
    v_id := public._restore_entry(v_user, v_payload, v_collection);
    select jsonb_build_object('entryId', e.id, 'entrySlug', e.slug, 'collectionId', x.id, 'collectionSlug', x.slug, 'collectionName', x.name)
    into v_result
    from public.entries e join public.collections x on x.user_id = e.user_id and x.id = e.collection_id
    where e.user_id = v_user and e.id = v_id;

  when 'node' then
    n := jsonb_populate_record(null::public.workspace_nodes, v_payload -> 'nodes' -> 0);
    v_entry := n.entry_id;
    perform 1 from public.entries e where e.user_id = v_user and e.id = v_entry for key share;
    if not found then
      raise exception 'The entry “%” it belonged to was deleted. Restore that entry first.', coalesce(v_item.context ->> 'entryTitle', 'Unknown')
        using errcode = 'P0002', hint = 'parent_missing';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('workspace:' || v_entry::text, 0));
    -- Back into its folder if that still exists, otherwise at the top of the workspace.
    select p.id into v_parent from public.workspace_nodes p
    where p.user_id = v_user and p.entry_id = v_entry and p.id = n.parent_id and p.kind = 'folder';
    v_name := public._trash_free_name(n.name, 200, array(
      select lower(s.name) from public.workspace_nodes s
      where s.user_id = v_user and s.entry_id = v_entry and coalesce(s.parent_id, s.entry_id) = coalesce(v_parent, v_entry)
    ));
    perform public._restore_workspace(v_user, v_entry, v_payload, n.id, v_parent, v_name);
    select jsonb_build_object('entryId', e.id, 'entrySlug', e.slug, 'nodeId', n.id, 'renamed', v_name <> n.name, 'name', v_name, 'movedToTop', n.parent_id is not null and v_parent is null)
    into v_result from public.entries e where e.user_id = v_user and e.id = v_entry;

  when 'checklist_item' then
    v_file := (v_payload -> 'items' -> 0 ->> 'file_id')::uuid;
    select e.id into v_entry
    from public.workspace_nodes f join public.entries e on e.user_id = f.user_id and e.id = f.entry_id
    where f.user_id = v_user and f.id = v_file and f.kind = 'checklist'
    for key share of f;
    if v_entry is null then
      raise exception 'The checklist “%” it belonged to was deleted. Restore that checklist first.', coalesce(v_item.context ->> 'fileName', 'Unknown')
        using errcode = 'P0002', hint = 'parent_missing';
    end if;
    perform public._restore_workspace(v_user, v_entry, v_payload - 'nodes', null, null, null);
    select jsonb_build_object('entryId', e.id, 'entrySlug', e.slug, 'nodeId', v_file)
    into v_result from public.entries e where e.user_id = v_user and e.id = v_entry;

  when 'label' then
    l := jsonb_populate_record(null::public.categories, v_payload -> 'label');
    perform 1 from public.collections x where x.user_id = v_user and x.id = l.collection_id for key share;
    if not found then
      raise exception 'The collection “%” it belonged to was deleted. Restore that collection first.', coalesce(v_item.context ->> 'collectionName', 'Unknown')
        using errcode = 'P0002', hint = 'parent_missing';
    end if;
    -- A label with the same name made since then simply gets the entries back.
    select x.id into v_id from public.categories x
    where x.user_id = v_user and x.collection_id = l.collection_id and lower(x.name) = lower(l.name);
    if v_id is null then
      insert into public.categories (id, user_id, name, created_at, updated_at, kind, collection_id)
      values (l.id, v_user, l.name, coalesce(l.created_at, now()), coalesce(l.updated_at, now()), l.kind, l.collection_id)
      returning id into v_id;
    end if;
    insert into public.entry_categories (user_id, entry_id, category_id)
    select v_user, e.id, v_id from public.entries e
    where e.user_id = v_user and e.collection_id = l.collection_id
      and e.id in (select x::uuid from jsonb_array_elements_text(coalesce(v_payload -> 'entries', '[]'::jsonb)) x)
    on conflict do nothing;
    select jsonb_build_object('collectionId', x.id, 'collectionSlug', x.slug, 'labelId', v_id)
    into v_result from public.collections x where x.user_id = v_user and x.id = l.collection_id;

  when 'quick_note' then
    q := jsonb_populate_record(null::public.quick_notes, v_payload -> 'note');
    insert into public.quick_notes (id, user_id, name, content, version, created_at, updated_at)
    values (q.id, v_user, q.name, coalesce(q.content, ''), coalesce(q.version, 1), coalesce(q.created_at, now()), coalesce(q.updated_at, now()));
    v_result := jsonb_build_object('noteId', q.id);

  when 'tasks' then
    if p_target is not null and not exists (select 1 from public.task_lists x where x.user_id = v_user and x.id = p_target) then
      raise exception 'That list no longer exists. Choose another one.' using errcode = 'P0002', hint = 'list_missing';
    end if;
    if p_target is null and exists (
      select 1 from jsonb_populate_recordset(null::public.tasks, coalesce(v_payload -> 'tasks', '[]'::jsonb)) t
      where not exists (select 1 from public.task_lists x where x.user_id = v_user and x.id = t.list_id)
    ) then
      raise exception 'The list “%” was deleted. Choose a list to restore into.', coalesce(v_item.context ->> 'listName', 'these tasks were in')
        using errcode = 'P0002', hint = 'list_missing';
    end if;
    perform public._restore_tasks(v_user, v_payload, p_target);
    v_result := jsonb_build_object('listId', (
      select t.list_id from public.tasks t
      where t.user_id = v_user and t.id = (v_payload -> 'tasks' -> 0 ->> 'id')::uuid
    ));

  when 'task_list' then
    tl := jsonb_populate_record(null::public.task_lists, v_payload -> 'list');
    insert into public.task_lists (id, user_id, group_id, name, icon, accent_color, is_inbox, position, show_completed, created_at, updated_at)
    values (
      tl.id, v_user,
      case when exists (select 1 from public.task_groups g where g.user_id = v_user and g.id = tl.group_id) then tl.group_id end,
      tl.name, tl.icon, tl.accent_color, false, 0, coalesce(tl.show_completed, true), coalesce(tl.created_at, now()), now()
    );
    perform public._restore_tasks(v_user, v_payload, tl.id);
    delete from public.task_deletions d where d.user_id = v_user and d.kind = 'list' and d.id = tl.id;
    v_result := jsonb_build_object('listId', tl.id);

  else
    raise exception 'This item can''t be restored.' using errcode = 'P0002', hint = 'deleted_item_missing';
  end case;

  return coalesce(v_result, '{}'::jsonb) || jsonb_build_object('kind', v_item.kind, 'title', v_item.title);
end;
$$;

revoke all on function public.trash_entry(uuid) from public, anon;
revoke all on function public.trash_collection(uuid, integer) from public, anon;
revoke all on function public.trash_workspace_node(uuid) from public, anon;
revoke all on function public.trash_checklist_item(uuid) from public, anon;
revoke all on function public.trash_label(uuid) from public, anon;
revoke all on function public.trash_quick_note(uuid) from public, anon;
revoke all on function public.trash_tasks(uuid[]) from public, anon;
revoke all on function public.trash_task_list(uuid, integer) from public, anon;
revoke all on function public.restore_deleted_item(uuid, uuid) from public, anon;
grant execute on function public.trash_entry(uuid) to authenticated;
grant execute on function public.trash_collection(uuid, integer) to authenticated;
grant execute on function public.trash_workspace_node(uuid) to authenticated;
grant execute on function public.trash_checklist_item(uuid) to authenticated;
grant execute on function public.trash_label(uuid) to authenticated;
grant execute on function public.trash_quick_note(uuid) to authenticated;
grant execute on function public.trash_tasks(uuid[]) to authenticated;
grant execute on function public.trash_task_list(uuid, integer) to authenticated;
grant execute on function public.restore_deleted_item(uuid, uuid) to authenticated;
