-- Recurring To Do tasks. A task can repeat every N days, weeks (optionally on chosen weekdays),
-- months or years from an anchor date. Completing it (from any device or route, one task or many)
-- creates the next occurrence in the same list: same title, notes, importance, linked entry and
-- steps (unchecked), due on the next date. Reopening the completed task removes that new
-- occurrence again if it hasn't been touched, so Undo leaves no stray copy behind.

create function public._task_recurrence_valid(p jsonb)
returns boolean
language sql immutable set search_path = '' as $$
  select p is null or (
    jsonb_typeof(p) = 'object'
    and (select bool_and(k in ('unit', 'every', 'weekdays', 'anchor')) from jsonb_object_keys(p) k)
    and p ->> 'unit' in ('day', 'week', 'month', 'year')
    and jsonb_typeof(p -> 'every') = 'number' and (p ->> 'every') ~ '^[0-9]{1,2}$' and (p ->> 'every')::int between 1 and 99
    and coalesce(p ->> 'anchor', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    and pg_input_is_valid(p ->> 'anchor', 'date')
    and (p ->> 'anchor') between '1900-01-01' and '2999-12-31'
    and (
      not p ? 'weekdays' or (
        p ->> 'unit' = 'week' and jsonb_typeof(p -> 'weekdays') = 'array' and jsonb_array_length(p -> 'weekdays') between 1 and 7
        and (select bool_and(jsonb_typeof(d) = 'number' and d::text ~ '^[0-6]$') from jsonb_array_elements(p -> 'weekdays') d)
      )
    )
  );
$$;

alter table public.tasks
  add column recurrence jsonb constraint tasks_recurrence_valid check (public._task_recurrence_valid(recurrence)),
  -- The occurrence completing this task created; managed by the trigger only.
  add column recurrence_next uuid;
grant insert (recurrence), update (recurrence) on public.tasks to authenticated;

/** The first occurrence of p_rule after p_after and not before p_today (mirrors nextOccurrence in src/lib/tasks/recurrence.ts). */
create function public._task_next_due(p_rule jsonb, p_after date, p_today date)
returns date
language plpgsql immutable set search_path = '' as $$
declare
  v_anchor date := (p_rule ->> 'anchor')::date;
  v_every int := (p_rule ->> 'every')::int;
  v_target date := greatest(p_after + 1, p_today, v_anchor);
  v_step int;
  v_months int;
  v_k int;
  v_date date;
  v_monday date;
begin
  case p_rule ->> 'unit'
  when 'day' then
    return v_anchor + (ceil((v_target - v_anchor)::numeric / v_every) * v_every)::int;
  when 'week' then
    if jsonb_array_length(coalesce(p_rule -> 'weekdays', '[]'::jsonb)) = 0 then
      return v_anchor + (ceil((v_target - v_anchor)::numeric / (7 * v_every)) * 7 * v_every)::int;
    end if;
    v_monday := v_anchor - (extract(isodow from v_anchor)::int - 1);
    for i in 0 .. 7 * v_every + 7 loop
      v_date := v_target + i;
      if ((v_date - (extract(isodow from v_date)::int - 1)) - v_monday) / 7 % v_every = 0
         and (p_rule -> 'weekdays') @> to_jsonb(extract(dow from v_date)::int) then
        return v_date;
      end if;
    end loop;
    return null;
  else
    v_step := case when p_rule ->> 'unit' = 'year' then 12 * v_every else v_every end;
    v_months := (extract(year from v_target)::int - extract(year from v_anchor)::int) * 12 + extract(month from v_target)::int - extract(month from v_anchor)::int;
    v_k := greatest(0, floor(v_months::numeric / v_step)::int * v_step);
    loop
      -- The anchor's day of the month, or the month's last day when it is shorter.
      v_date := least(
        (date_trunc('month', v_anchor) + make_interval(months => v_k))::date + (extract(day from v_anchor)::int - 1),
        (date_trunc('month', v_anchor) + make_interval(months => v_k + 1))::date - 1
      );
      if v_date >= v_target then
        return v_date;
      end if;
      v_k := v_k + v_step;
    end loop;
  end case;
end;
$$;

/** Today in the account's time zone (UTC when none is set or it is unknown). */
create function public._account_today(p_user uuid)
returns date
language sql stable set search_path = '' as $$
  select (now() at time zone coalesce(
    (select z.name from public.users u join pg_catalog.pg_timezone_names z on z.name = u.settings ->> 'timeZone' where u.id = p_user),
    'UTC'
  ))::date;
$$;

create function public.tasks_recur()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_next public.tasks;
  v_id uuid;
begin
  if old.completed_at is null and new.completed_at is not null and new.recurrence is not null then
    insert into public.tasks (user_id, list_id, title, notes, important, due_date, entry_id, position, recurrence)
    values (
      new.user_id, new.list_id, new.title, new.notes, new.important,
      public._task_next_due(new.recurrence, coalesce(new.due_date, public._account_today(new.user_id)), public._account_today(new.user_id)),
      new.entry_id, new.position, new.recurrence
    )
    returning id into v_id;
    insert into public.task_steps (user_id, task_id, title, completed, position)
    select s.user_id, v_id, s.title, false, s.position from public.task_steps s where s.user_id = new.user_id and s.task_id = new.id;
    -- The series continues on the new task; this one is a finished occurrence.
    new.recurrence := null;
    new.recurrence_next := v_id;
  elsif old.completed_at is not null and new.completed_at is null and old.recurrence_next is not null then
    select * into v_next from public.tasks t where t.user_id = new.user_id and t.id = old.recurrence_next;
    -- Reopened (e.g. Undo): take the series back, removing the next occurrence if nobody has touched it.
    if found and v_next.completed_at is null and v_next.updated_at = v_next.created_at
       and not exists (select 1 from public.task_steps s where s.task_id = v_next.id and (s.updated_at <> v_next.created_at or s.created_at <> v_next.created_at)) then
      new.recurrence := v_next.recurrence;
      delete from public.tasks t where t.user_id = new.user_id and t.id = v_next.id;
    end if;
    new.recurrence_next := null;
  elsif new.recurrence_next is distinct from old.recurrence_next then
    new.recurrence_next := old.recurrence_next;
  end if;
  return new;
end;
$$;

create trigger tasks_recur before update on public.tasks for each row execute function public.tasks_recur();

revoke all on function public._task_next_due(jsonb, date, date) from public, anon, authenticated;
revoke all on function public._account_today(uuid) from public, anon, authenticated;
revoke all on function public.tasks_recur() from public, anon, authenticated;

/** Insert To Do tasks and their steps from a snapshot; tasks whose list is gone go to p_list. */
create or replace function public._restore_tasks(p_user uuid, p_snapshot jsonb, p_list uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.tasks (id, user_id, list_id, title, notes, notes_rev, important, due_date, my_day_on, completed_at, entry_id, position, created_at, updated_at, recurrence)
  select t.id, p_user,
         case when exists (select 1 from public.task_lists l where l.user_id = p_user and l.id = t.list_id) then t.list_id else p_list end,
         t.title, coalesce(t.notes, ''), coalesce(t.notes_rev, 0), coalesce(t.important, false), t.due_date, t.my_day_on, t.completed_at,
         case when exists (select 1 from public.entries e where e.user_id = p_user and e.id = t.entry_id) then t.entry_id end,
         coalesce(t.position, 0), coalesce(t.created_at, now()), now(),
         case when public._task_recurrence_valid(t.recurrence) then t.recurrence end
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

/**
 * To Do lists with their tasks and steps from an export. Groups are matched by name (created when
 * missing); a task's linked entry is found by collection name and entry title when it exists.
 */
create or replace function public.import_task_lists(p_lists jsonb)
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
      insert into public.tasks (user_id, list_id, title, notes, important, due_date, my_day_on, completed_at, entry_id, position, recurrence)
      values (
        v_user, v_list, btrim(t ->> 'title'), coalesce(t ->> 'notes', ''), coalesce((t ->> 'important')::boolean, false),
        (t ->> 'dueDate')::date, (t ->> 'myDayOn')::date, least((t ->> 'completedAt')::timestamptz, now()), v_entry, v_position::integer,
        case when public._task_recurrence_valid(t -> 'recurrence') then t -> 'recurrence' end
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
