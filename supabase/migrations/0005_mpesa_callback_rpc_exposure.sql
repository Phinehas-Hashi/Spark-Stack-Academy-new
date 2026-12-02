-- Public RPC wrapper is intentionally invoker-security and callable only by service_role.
-- The private implementation remains inaccessible to browser roles.
create or replace function public.process_mpesa_stk_callback(
  p_checkout_request_id text,
  p_result_code integer,
  p_result_desc text,
  p_amount numeric,
  p_receipt text,
  p_phone text,
  p_payload jsonb
) returns jsonb
language sql
security invoker
set search_path = pg_catalog, private
as $$
  select private.process_mpesa_stk_callback(
    p_checkout_request_id,p_result_code,p_result_desc,p_amount,p_receipt,p_phone,p_payload
  );
$$;

revoke all on function public.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.process_mpesa_stk_callback(text,integer,text,numeric,text,text,jsonb) to service_role;
