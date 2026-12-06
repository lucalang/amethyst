-- Import: brings an Amethyst export (or entries from a CSV file) into the caller's account. Nothing
-- existing is changed: collections, entries, quick notes and To Do lists are always created anew.
-- Each call is one transaction, so a batch is imported completely or not at all. Payloads are
-- validated by the app first; table constraints and triggers still apply to every row.

/** An artwork link the caller may keep: web links, or uploads that belong to the caller. */
create function public._import_image(p_user uuid, p_url text)
returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_url is null or btrim(p_url) = '' then null
    when p_url ~* '^https?://' and char_length(p_url) <= 2048 then p_url
    when p_url ~ '^/api/attachments/[^/?#]+$'
      and exists (select 1 from public.attachment_objects a where a.user_id = p_user and a.name = substr(p_url, char_length('/api/attachments/') + 1))
      then p_url
    else null
  end;
$$;

/** Files and folders of one workspace level, then their children (at most 32 levels deep). */
create function public._import_nodes(p_user uuid, p_entry uuid, p_parent uuid, p_nodes jsonb, p_depth integer)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n jsonb;
  v_id uuid;
  v_kind text;
  v_count integer := 0;
  v_item jsonb;
  v_item_id uuid;
  v_item_position bigint;
begin
  if p_depth > 32 then
    raise exception 'Folders can be nested at most 32 levels deep.' using errcode = '22023';
  end if;
  for n in select value from jsonb_array_elements(coalesce(p_nodes, '[]'::jsonb)) loop
    v_kind := n ->> 'kind';
    insert into public.workspace_nodes (user_id, entry_id, parent_id, kind, name, content, include_in_cover_progress, markdown_tasks_total, markdown_tasks_checked)
    values (
      p_user, p_entry, p_parent, v_kind, n ->> 'name',
      case when v_kind = 'note' then coalesce(n ->> 'content', '') else '' end,
      case when v_kind = 'folder' then false else coalesce((n ->> 'includeInCoverProgress')::boolean, v_kind = 'checklist') end,
      case when v_kind = 'note' then coalesce((n ->> 'markdownTotal')::integer, 0) else 0 end,
      case when v_kind = 'note' then coalesce((n ->> 'markdownChecked')::integer, 0) else 0 end
    )
    returning id into v_id;
    v_count := v_count + 1;

    if v_kind = 'checklist' then
      for v_item, v_item_position in select value, ordinality from jsonb_array_elements(coalesce(n -> 'items', '[]'::jsonb)) with ordinality loop
        insert into public.workspace_checklist_items (user_id, file_id, label, checked, position, notes, starred, due_date)
        values (
          p_user, v_id, v_item ->> 'label', coalesce((v_item ->> 'checked')::boolean, false), v_item_position::integer,
          coalesce(v_item ->> 'notes', ''), coalesce((v_item ->> 'starred')::boolean, false), (v_item ->> 'dueDate')::date
        )
        returning id into v_item_id;
        insert into public.workspace_checklist_steps (user_id, item_id, label, checked, position)
        select p_user, v_item_id, s.value ->> 'label', coalesce((s.value ->> 'checked')::boolean, false), s.ordinality::integer
        from jsonb_array_elements(coalesce(v_item -> 'steps', '[]'::jsonb)) with ordinality as s;
      end loop;
    elsif v_kind = 'folder' then
      v_count := v_count + public._import_nodes(p_user, p_entry, v_id, n -> 'children', p_depth + 1);
    end if;
  end loop;
  return v_count;
end;
$$;

/** Entries (with labels by name, Home pin and workspace) into one of the caller's collections. */
create function public._import_entries(p_user uuid, p_collection uuid, p_entries jsonb, p_skip_existing boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  e jsonb;
  v_id uuid;
  v_created uuid[] := '{}';
  v_skipped integer := 0;
  v_title text;
begin
  -- Keeps the collection from being deleted (or receiving duplicates from a parallel import) meanwhile.
  perform 1 from public.collections c where c.user_id = p_user and c.id = p_collection for update;
  if not found then
    raise exception 'That collection no longer exists.' using errcode = 'P0002', hint = 'not_found';
  end if;
  for e in select value from jsonb_array_elements(coalesce(p_entries, '[]'::jsonb)) loop
    v_title := btrim(e ->> 'title');
    if p_skip_existing and exists (
      select 1 from public.entries x where x.user_id = p_user and x.collection_id = p_collection and lower(x.title) = lower(v_title)
    ) then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    insert into public.entries (
      user_id, collection_id, kind, title, platform, cover_url, cover_shape, banner_url, progress_label, release_date,
      frame, workspace_theme, metadata, created_at
    ) values (
      p_user, p_collection, 'custom', v_title, nullif(btrim(e ->> 'platform'), ''),
      public._import_image(p_user, e ->> 'coverUrl'),
      coalesce(e ->> 'coverShape', 'portrait'),
      public._import_image(p_user, e ->> 'bannerUrl'),
      nullif(btrim(e ->> 'progressLabel'), ''),
      (e ->> 'releaseDate')::date,
      case when public._cosmetic_allowed(p_user, e ->> 'frame', 'frame') then e ->> 'frame' end,
      case when public._cosmetic_allowed(p_user, e ->> 'workspaceTheme', 'theme') then e ->> 'workspaceTheme' end,
      coalesce(e -> 'metadata', '{}'::jsonb),
      least(coalesce((e ->> 'createdAt')::timestamptz, now()), now())
    )
    returning id into v_id;
    v_created := v_created || v_id;

    if jsonb_array_length(coalesce(e -> 'labels', '[]'::jsonb)) > 0 then
      insert into public.categories (user_id, name, collection_id)
      select distinct p_user, btrim(l), p_collection from jsonb_array_elements_text(e -> 'labels') l
      on conflict (user_id, collection_id, lower(name)) do nothing;
      insert into public.entry_categories (user_id, entry_id, category_id)
      select p_user, v_id, c.id from public.categories c
      where c.user_id = p_user and c.collection_id = p_collection
        and lower(c.name) in (select lower(btrim(l)) from jsonb_array_elements_text(e -> 'labels') l)
      on conflict do nothing;
    end if;

    if coalesce((e ->> 'pinned')::boolean, false) then
      insert into public.entry_pins (user_id, entry_id) values (p_user, v_id) on conflict do nothing;
    end if;

    perform public._import_nodes(p_user, v_id, null, e -> 'workspace', 1);
  end loop;
  return jsonb_build_object('created', cardinality(v_created), 'skipped', v_skipped, 'entryIds', to_jsonb(v_created));
end;
$$;

/** Import entries into an existing collection of the caller. */
create function public.import_entries(p_collection_id uuid, p_entries jsonb, p_skip_existing boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) > 2000 then
    raise exception 'Import at most 2,000 entries at a time.' using errcode = '22023';
  end if;
  return public._import_entries(v_user, p_collection_id, p_entries, p_skip_existing);
end;
$$;

/**
 * Create a collection from an export: settings, labels, saved filters and (optionally) entries.
 * A taken name gets a numbered suffix. Returns the new collection and what was created.
 */
create function public.import_collection(p_collection jsonb)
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

/** Quick notes from an export. Returns the new notes' ids. */
create function public.import_quick_notes(p_notes jsonb)
returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_ids uuid[];
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if jsonb_typeof(p_notes) <> 'array' or jsonb_array_length(p_notes) > 1000 then
    raise exception 'Import at most 1,000 quick notes at a time.' using errcode = '22023';
  end if;
  with inserted as (
    insert into public.quick_notes (user_id, name, content, created_at, updated_at)
    select v_user, btrim(n.value ->> 'name'), coalesce(n.value ->> 'content', ''),
           least(coalesce((n.value ->> 'createdAt')::timestamptz, now()), now()),
           least(coalesce((n.value ->> 'updatedAt')::timestamptz, now()), now())
    from jsonb_array_elements(p_notes) n
    returning id
  )
  select coalesce(array_agg(id), '{}') into v_ids from inserted;
  return v_ids;
end;
$$;

/**
 * To Do lists with their tasks and steps from an export. Groups are matched by name (created when
 * missing); a task's linked entry is found by collection name and entry title when it exists.
 */
create function public.import_task_lists(p_lists jsonb)
returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  l jsonb;
  t jsonb;
  v_group uuid;
  v_list uuid;
  v_task uuid;
  v_entry uuid;
  v_lists uuid[] := '{}';
  v_position bigint;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if jsonb_typeof(p_lists) <> 'array' or jsonb_array_length(p_lists) > 500 then
    raise exception 'Import at most 500 lists at a time.' using errcode = '22023';
  end if;
  for l in select value from jsonb_array_elements(p_lists) loop
    v_group := null;
    if nullif(btrim(l ->> 'group'), '') is not null then
      select g.id into v_group from public.task_groups g where g.user_id = v_user and lower(g.name) = lower(btrim(l ->> 'group')) order by g.position limit 1;
      if v_group is null then
        insert into public.task_groups (user_id, name) values (v_user, btrim(l ->> 'group')) returning id into v_group;
      end if;
    end if;
    insert into public.task_lists (user_id, group_id, name, icon, accent_color, show_completed)
    values (v_user, v_group, btrim(l ->> 'name'), l ->> 'icon', l ->> 'accentColor', coalesce((l ->> 'showCompleted')::boolean, true))
    returning id into v_list;
    v_lists := v_lists || v_list;

    for t, v_position in select value, ordinality from jsonb_array_elements(coalesce(l -> 'tasks', '[]'::jsonb)) with ordinality loop
      v_entry := null;
      if t ? 'entry' then
        select e.id into v_entry
        from public.entries e join public.collections c on c.user_id = e.user_id and c.id = e.collection_id
        where e.user_id = v_user and lower(e.title) = lower(t -> 'entry' ->> 'title') and lower(c.name) = lower(t -> 'entry' ->> 'collection')
        order by e.created_at desc limit 1;
      end if;
      insert into public.tasks (user_id, list_id, title, notes, important, due_date, my_day_on, completed_at, entry_id, position)
      values (
        v_user, v_list, btrim(t ->> 'title'), coalesce(t ->> 'notes', ''), coalesce((t ->> 'important')::boolean, false),
        (t ->> 'dueDate')::date, (t ->> 'myDayOn')::date, least((t ->> 'completedAt')::timestamptz, now()), v_entry, v_position::integer
      )
      returning id into v_task;
      insert into public.task_steps (user_id, task_id, title, completed, position)
      select v_user, v_task, btrim(s.value ->> 'title'), coalesce((s.value ->> 'completed')::boolean, false), s.ordinality::integer
      from jsonb_array_elements(coalesce(t -> 'steps', '[]'::jsonb)) with ordinality as s;
    end loop;
  end loop;
  return v_lists;
end;
$$;

revoke all on function public._import_image(uuid, text) from public, anon, authenticated;
revoke all on function public._import_nodes(uuid, uuid, uuid, jsonb, integer) from public, anon, authenticated;
revoke all on function public._import_entries(uuid, uuid, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.import_entries(uuid, jsonb, boolean) from public, anon;
revoke all on function public.import_collection(jsonb) from public, anon;
revoke all on function public.import_quick_notes(jsonb) from public, anon;
revoke all on function public.import_task_lists(jsonb) from public, anon;
grant execute on function public.import_entries(uuid, jsonb, boolean) to authenticated;
grant execute on function public.import_collection(jsonb) to authenticated;
grant execute on function public.import_quick_notes(jsonb) to authenticated;
grant execute on function public.import_task_lists(jsonb) to authenticated;
