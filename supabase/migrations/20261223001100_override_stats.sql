-- "Overrides activated" for Stats → Minigames → Everyone. Overrides stay hidden from players, so this is
-- admin-only and returns totals only: how many overrides took effect at least once, and how many rigged plays
-- they covered in all, across every game and every player.
begin;

create function public.admin_override_stats()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.app_admins where user_id = auth.uid()) then
    raise exception 'Not found.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'activated', (select count(distinct override_id) from public.admin_override_uses),
    'plays', (select count(*) from public.admin_override_uses)
  );
end;
$$;
revoke all on function public.admin_override_stats() from public, anon;
grant execute on function public.admin_override_stats() to authenticated;

commit;
