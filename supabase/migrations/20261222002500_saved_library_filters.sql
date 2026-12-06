-- Saved library filters: named combinations of search, progress, labels and sort for one collection.
-- They go away with their collection; label ids that no longer exist are ignored when applied.

create table public.saved_library_filters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  collection_id uuid not null,
  name text not null
    constraint saved_library_filters_name_valid check (name = btrim(name) and char_length(name) between 1 and 40 and name !~ '[[:cntrl:]]'),
  query text not null default ''
    constraint saved_library_filters_query_valid check (query = btrim(query) and char_length(query) <= 100),
  status text not null default 'all'
    constraint saved_library_filters_status_valid check (status in ('all', 'in_progress', 'completed', 'not_started')),
  sort text not null default 'recent'
    constraint saved_library_filters_sort_valid check (sort in ('recent', 'title', 'progress', 'added')),
  label_ids uuid[] not null default '{}'
    constraint saved_library_filters_labels_valid check (cardinality(label_ids) <= 50),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, collection_id) references public.collections (user_id, id) on delete cascade
);
create unique index saved_library_filters_name_key on public.saved_library_filters (user_id, collection_id, lower(name));
create index saved_library_filters_collection_idx on public.saved_library_filters (user_id, collection_id, position);

create function public.saved_library_filters_guard()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id <> old.user_id or new.collection_id <> old.collection_id then
      raise exception 'Saved filters cannot move between collections.' using errcode = '23514';
    end if;
    new.created_at := old.created_at;
    new.updated_at := now();
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('saved_library_filters:' || new.user_id::text || ':' || new.collection_id::text, 0));
  if (select count(*) from public.saved_library_filters f where f.user_id = new.user_id and f.collection_id = new.collection_id) >= 24 then
    raise exception 'You can save up to 24 filters per collection. Delete one to save another.' using errcode = 'P0001', hint = 'saved_filter_limit';
  end if;
  new.position := coalesce((select max(f.position) + 1 from public.saved_library_filters f where f.user_id = new.user_id and f.collection_id = new.collection_id), 0);
  return new;
end;
$$;
revoke execute on function public.saved_library_filters_guard() from public, anon, authenticated;
create trigger saved_library_filters_guard before insert or update on public.saved_library_filters
  for each row execute function public.saved_library_filters_guard();

alter table public.saved_library_filters enable row level security;
create policy owner_access on public.saved_library_filters for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.saved_library_filters from public, anon, authenticated;
grant select, delete on public.saved_library_filters to authenticated;
grant insert (collection_id, name, query, status, sort, label_ids),
  update (name, query, status, sort, label_ids) on public.saved_library_filters to authenticated;
grant all on public.saved_library_filters to service_role;
