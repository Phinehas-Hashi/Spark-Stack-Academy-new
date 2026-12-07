create table if not exists public.spark_ai_global_daily_usage (
  usage_date date primary key,
  request_count integer not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now()
);
alter table public.spark_ai_global_daily_usage enable row level security;
revoke all on public.spark_ai_global_daily_usage from public, anon, authenticated;
grant select, insert, update on public.spark_ai_global_daily_usage to service_role;

drop function if exists public.consume_spark_ai_daily_quota(uuid, date, integer);
create or replace function public.consume_spark_ai_daily_quota(
  p_profile_id uuid, p_usage_date date, p_daily_limit integer, p_global_limit integer
) returns boolean
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare global_count integer; user_count integer;
begin
  if p_profile_id is null or p_daily_limit < 1 or p_daily_limit > 100 or p_global_limit < 1 or p_global_limit > 1000 then return false; end if;
  insert into public.spark_ai_global_daily_usage (usage_date, request_count) values (p_usage_date, 1)
  on conflict (usage_date) do update set request_count = public.spark_ai_global_daily_usage.request_count + 1, updated_at = now()
  where public.spark_ai_global_daily_usage.request_count < p_global_limit
  returning request_count into global_count;
  if global_count is null then return false; end if;
  insert into public.spark_ai_daily_usage (profile_id, usage_date, request_count) values (p_profile_id, p_usage_date, 1)
  on conflict (profile_id, usage_date) do update set request_count = public.spark_ai_daily_usage.request_count + 1, updated_at = now()
  where public.spark_ai_daily_usage.request_count < p_daily_limit
  returning request_count into user_count;
  if user_count is null then
    update public.spark_ai_global_daily_usage set request_count = greatest(0, request_count - 1), updated_at = now() where usage_date = p_usage_date;
    return false;
  end if;
  return true;
end;
$$;
revoke all on function public.consume_spark_ai_daily_quota(uuid, date, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_spark_ai_daily_quota(uuid, date, integer, integer) to service_role;
