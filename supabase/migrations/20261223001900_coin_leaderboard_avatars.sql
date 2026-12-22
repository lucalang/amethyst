-- The Throne Room shows profile pictures: each player on the Most Coins leaderboard now carries the member id their
-- picture is served under (/api/profiles/<id>/avatar). Only for members with a username and a picture; players shown
-- under an arcade alias stay anonymous.
begin;

create or replace function public.coin_leaderboard(p_limit integer default 25)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 50);
  v_result jsonb;
begin
  if v_user is null then
    raise exception 'Sign in required.' using errcode = '42501';
  end if;
  with ranked as (
    select w.user_id, w.balance, row_number() over (order by w.balance desc, w.updated_at, w.user_id) as rank
      from public.coin_wallets w where w.balance > 0
  ),
  shown as (
    select r.*, jsonb_build_object('rank', r.rank, 'name', public._arcade_name(r.user_id), 'balance', r.balance, 'you', r.user_id = v_user,
             'avatar', (select u.id from public.users u where u.id = r.user_id and u.display_name is not null and u.avatar_url is not null)) as item
      from ranked r
     where r.rank <= v_limit or r.user_id = v_user
  )
  select jsonb_build_object(
    'players', (select count(*) from ranked),
    'top', coalesce((select jsonb_agg(s.item order by s.rank) from shown s where s.rank <= v_limit), '[]'::jsonb),
    'you', (select s.item from shown s where s.user_id = v_user)
  ) into v_result;
  return v_result;
end;
$$;

commit;
