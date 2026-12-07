create or replace function public.consume_spark_ai_daily_quota(
  p_profile_id uuid,
  p_usage_date date,
  p_daily_limit integer
) returns boolean
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare consumed integer;
begin
  if p_profile_id is null or p_daily_limit < 1 or p_daily_limit > 100 then return false; end if;
  insert into public.spark_ai_daily_usage (profile_id, usage_date, request_count)
  values (p_profile_id, p_usage_date, 1)
  on conflict (profile_id, usage_date)
  do update set request_count = public.spark_ai_daily_usage.request_count + 1, updated_at = now()
  where public.spark_ai_daily_usage.request_count < p_daily_limit
  returning request_count into consumed;
  return consumed is not null;
end;
$$;
revoke all on function public.consume_spark_ai_daily_quota(uuid, date, integer) from public, anon, authenticated;
grant execute on function public.consume_spark_ai_daily_quota(uuid, date, integer) to service_role;
