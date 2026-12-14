-- Admin coins and gambling limits:
-- 1. Admins can give or take up to 100,000,000 coins at once (was 1,000,000), and taking no longer needs a reason
--    (it's still logged; an empty reason is stored as none).
-- 2. Mines and Towers no longer cap a round's payout at 100,000,000. The only limit left is what a wallet can hold
--    (2,147,483,647 coins, the size of the balance column): a payout that would pass it fills the wallet instead of
--    failing the cash-out.
-- 3. Wallets' lifetime `earned` and `spent` totals become bigint, so big gifts and wins can't overflow them.
begin;

-- Replaces exactly one occurrence of `p_from` in a function's live definition (all occurrences when p_all).
create function pg_temp.patch(p_fn regprocedure, p_from text, p_to text, p_all boolean default false)
returns void
language plpgsql as $$
declare
  v_def text := pg_get_functiondef(p_fn);
  v_count integer := (length(v_def) - length(replace(v_def, p_from, ''))) / greatest(length(p_from), 1);
begin
  if v_count = 0 or (v_count > 1 and not p_all) then
    raise exception '%: expected exactly one "%", found %', p_fn, left(p_from, 80), v_count;
  end if;
  execute replace(v_def, p_from, p_to);
end;
$$;

-- 1. Admin coins
select pg_temp.patch('public.admin_adjust_coins(uuid, uuid, integer, text)',
  $f$  if p_amount is null or p_amount = 0 or abs(p_amount) > 1000000 then
    raise exception 'Enter an amount between 1 and 1,000,000 coins.' using errcode = '22023';$f$,
  $f$  if p_amount is null or p_amount = 0 or abs(p_amount) > 100000000 then
    raise exception 'Enter an amount between 1 and 100,000,000 coins.' using errcode = '22023';$f$);
select pg_temp.patch('public.admin_adjust_coins(uuid, uuid, integer, text)',
  $f$  if char_length(v_reason) not between 3 and 200 then
    raise exception 'Add a short reason (3 to 200 characters).' using errcode = '22023';$f$,
  $f$  if char_length(v_reason) > 200 then
    raise exception 'Keep the reason under 200 characters.' using errcode = '22023';$f$);
select pg_temp.patch('public.admin_adjust_coins(uuid, uuid, integer, text)',
  $f$'reason', v_reason$f$, $f$'reason', nullif(v_reason, '')$f$, true);

select pg_temp.patch('public.admin_send_gift(uuid, uuid, text, jsonb, text)',
  $f$    if v_amount is null or v_amount not between 1 and 1000000 then
      raise exception 'Enter an amount between 1 and 1,000,000 coins.' using errcode = '22023';$f$,
  $f$    if v_amount is null or v_amount not between 1 and 100000000 then
      raise exception 'Enter an amount between 1 and 100,000,000 coins.' using errcode = '22023';$f$);

-- 2. Uncapped Mines and Towers payouts (only what the wallet can hold)
select pg_temp.patch('public._mines_cash(uuid)',
  $f$  v_payout := least(floor(r.bet * r.multiplier), 100000000)::integer;$f$,
  $f$  v_payout := least(floor(r.bet * r.multiplier), 2147483647 - coalesce((select balance from public.coin_wallets where user_id = r.user_id), 0))::integer;$f$);
select pg_temp.patch('public._towers_cash(uuid)',
  $f$  v_payout := least(floor(r.bet * r.multiplier), 100000000)::integer;$f$,
  $f$  v_payout := least(floor(r.bet * r.multiplier), 2147483647 - coalesce((select balance from public.coin_wallets where user_id = r.user_id), 0))::integer;$f$);

-- 3. Lifetime totals that only grow
alter table public.coin_wallets alter column earned type bigint, alter column spent type bigint;

commit;
