-- Founder-only Premium pricing mutation, with atomic history capture.
create or replace function public.set_premium_plan_price(
  p_pricing_key text,p_amount_kes numeric,p_changed_by uuid,p_reason text default ''
) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_previous numeric(12,2);
  v_id uuid;
begin
  if p_pricing_key not in ('premium_monthly','premium_annual') then
    raise exception 'Unsupported premium pricing key';
  end if;
  if p_amount_kes is null or p_amount_kes<=0 or p_amount_kes>10000000 then
    raise exception 'Premium price must be greater than zero and within the allowed range';
  end if;
  if p_changed_by is null then raise exception 'Founder identity is required'; end if;
  select amount_kes into v_previous from public.platform_pricing
    where pricing_key=p_pricing_key for update;
  insert into public.platform_pricing(pricing_key,amount_kes,currency,updated_by,updated_at)
    values(p_pricing_key,p_amount_kes,'KES',p_changed_by,now())
    on conflict(pricing_key) do update set amount_kes=excluded.amount_kes,
      currency='KES',updated_by=excluded.updated_by,updated_at=now()
    returning id into v_id;
  insert into public.platform_pricing_history(
    pricing_id,pricing_key,previous_amount_kes,new_amount_kes,changed_by,reason
  ) values(v_id,p_pricing_key,v_previous,p_amount_kes,p_changed_by,left(coalesce(p_reason,''),500));
  return jsonb_build_object('success',true,'pricing_key',p_pricing_key,
    'previous_amount_kes',v_previous,'amount_kes',p_amount_kes);
end;
$$;
revoke all on function public.set_premium_plan_price(text,numeric,uuid,text) from public,anon,authenticated;
grant execute on function public.set_premium_plan_price(text,numeric,uuid,text) to service_role;
