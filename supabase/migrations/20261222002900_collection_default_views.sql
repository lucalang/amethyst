-- Custom default views: the progress filter, sort and labels a collection opens with (its layout
-- was already remembered). Null means the usual view. Recently deleted and import keep it too.

alter table public.collections add column default_view jsonb
  constraint collections_default_view_valid check (default_view is null or (jsonb_typeof(default_view) = 'object' and pg_column_size(default_view) <= 4096));
grant update (default_view) on public.collections to authenticated;

/**
 * Restore one item and remove it from Recently deleted, all or nothing. `p_target` picks another
 * collection (entries) or list (tasks) when the original one is gone. Returns where it landed.
 */
create or replace function public.restore_deleted_item(p_item_id uuid, p_target uuid default null)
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
      progress_label, default_template_id, slug, layout, identity, default_view
    ) values (
      c.id, v_user, v_name,
      case when not exists (select 1 from public.collections x where x.user_id = v_user and x.legacy_slug = c.legacy_slug) then c.legacy_slug end,
      coalesce(c.created_at, now()), now(), 0, coalesce(c.description, ''), c.icon, c.accent_color, c.banner_url, c.progress_label,
      case when exists (select 1 from public.workspace_templates t where t.user_id = v_user and t.id = c.default_template_id) then c.default_template_id end,
      coalesce(c.slug, ''), coalesce(c.layout, 'gallery'), coalesce(c.identity, '{}'::jsonb), c.default_view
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

/**
 * Create a collection from an export: settings, labels, saved filters and (optionally) entries.
 * A taken name gets a numbered suffix. Returns the new collection and what was created.
 */
create or replace function public.import_collection(p_collection jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_name text;
  v_result jsonb;
  f jsonb;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if jsonb_typeof(p_collection) <> 'object' or jsonb_array_length(coalesce(p_collection -> 'entries', '[]'::jsonb)) > 2000 then
    raise exception 'Import at most 2,000 entries at a time.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('collections:' || v_user::text, 0));
  v_name := public._trash_free_name(btrim(p_collection ->> 'name'), 60, array(select lower(c.name) from public.collections c where c.user_id = v_user));
  insert into public.collections (user_id, name, position, description, icon, accent_color, banner_url, progress_label, layout, identity)
  values (
    v_user, v_name, 0, coalesce(p_collection ->> 'description', ''), p_collection ->> 'icon', p_collection ->> 'accentColor',
    public._import_image(v_user, p_collection ->> 'bannerUrl'), nullif(btrim(p_collection ->> 'progressLabel'), ''),
    coalesce(p_collection ->> 'layout', 'gallery'), coalesce(p_collection -> 'identity', '{}'::jsonb)
  )
  returning id into v_id;

  insert into public.categories (user_id, name, collection_id)
  select distinct v_user, btrim(l), v_id from jsonb_array_elements_text(coalesce(p_collection -> 'labels', '[]'::jsonb)) l
  on conflict (user_id, collection_id, lower(name)) do nothing;

  -- The view it opens with; its labels travel by name like everything else.
  if jsonb_typeof(p_collection -> 'defaultView') = 'object' then
    update public.collections c set default_view = jsonb_build_object(
      'status', coalesce(p_collection -> 'defaultView' ->> 'status', 'all'),
      'sort', coalesce(p_collection -> 'defaultView' ->> 'sort', 'recent'),
      'labelIds', coalesce((
        select jsonb_agg(x.id) from public.categories x
        where x.user_id = v_user and x.collection_id = v_id
          and lower(x.name) in (select lower(btrim(l)) from jsonb_array_elements_text(coalesce(p_collection -> 'defaultView' -> 'labels', '[]'::jsonb)) l)
      ), '[]'::jsonb)
    )
    where c.user_id = v_user and c.id = v_id;
  end if;

  v_result := public._import_entries(v_user, v_id, p_collection -> 'entries', false);

  for f in select value from jsonb_array_elements(coalesce(p_collection -> 'savedFilters', '[]'::jsonb)) loop
    insert into public.saved_library_filters (user_id, collection_id, name, query, status, sort, label_ids)
    values (
      v_user, v_id, f ->> 'name', coalesce(f ->> 'query', ''), coalesce(f ->> 'status', 'all'), coalesce(f ->> 'sort', 'recent'),
      array(
        select c.id from public.categories c
        where c.user_id = v_user and c.collection_id = v_id
          and lower(c.name) in (select lower(btrim(l)) from jsonb_array_elements_text(coalesce(f -> 'labels', '[]'::jsonb)) l)
      )
    )
    on conflict do nothing;
  end loop;

  select v_result || jsonb_build_object('collectionId', c.id, 'collectionSlug', c.slug, 'name', c.name)
  into v_result from public.collections c where c.user_id = v_user and c.id = v_id;
  return v_result;
end;
$$;
