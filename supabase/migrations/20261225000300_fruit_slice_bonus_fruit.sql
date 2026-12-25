-- Fruit Slice: golden fruit is worth ten points and the pomegranate up to forty, so a score may now pass twice the fruit.
do $$
declare
  body text := pg_get_functiondef('public._arcade_run_plausible(text, integer, jsonb)'::regprocedure);
  before text := 'return a is not null and p_score <= a * 2 and b >= 0 and b <= a;';
begin
  if position('''pomegranate''' in body) > 0 then return; end if;
  if position(before in body) = 0 then raise exception 'The fruit-slice check was not found.'; end if;
  execute replace(body, before, $new$return a is not null and b >= 0 and b <= a
      and coalesce(public._run_metric(p_metrics, 'golden'), 0) between 0 and a
      and coalesce(public._run_metric(p_metrics, 'pomegranate'), 0) between 0 and 40
      and p_score <= a * 2 + coalesce(public._run_metric(p_metrics, 'golden'), 0) * 9 + coalesce(public._run_metric(p_metrics, 'pomegranate'), 0);$new$);
end $$;
