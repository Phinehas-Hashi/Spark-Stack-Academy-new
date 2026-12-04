CREATE OR REPLACE FUNCTION public.set_commercial_price(p_price_key text, p_amount_kes numeric, p_founder_id uuid, p_reason text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare v_previous numeric(12,2); v_status text; v_label text;
begin
 if p_founder_id is null then raise exception 'Founder identity is required'; end if;
 if p_amount_kes is null or p_amount_kes<=0 or p_amount_kes>10000000 then
   raise exception 'Price must be greater than zero and within the permitted limit';
 end if;
 select amount_kes,status,label into v_previous,v_status,v_label
 from public.commercial_price_catalogue where price_key=p_price_key for update;
 if not found then raise exception 'Unknown price catalogue key'; end if;
 update public.commercial_price_catalogue set amount_kes=p_amount_kes,status='approved',
   approved_by=p_founder_id,approved_at=now(),updated_by=p_founder_id,updated_at=now()
 where price_key=p_price_key;
 insert into public.commercial_price_history(price_key,previous_amount_kes,new_amount_kes,changed_by,reason,action)
 values(p_price_key,v_previous,p_amount_kes,p_founder_id,left(coalesce(p_reason,''),500),
   case when v_previous is null then 'created' when v_previous<>p_amount_kes then 'price_changed' else 'approved' end);
 if p_price_key in ('premium_monthly','premium_annual') then
   insert into public.platform_pricing(pricing_key,amount_kes,currency,updated_by,updated_at)
   values(p_price_key,p_amount_kes,'KES',p_founder_id,now())
   on conflict(pricing_key) do update set amount_kes=excluded.amount_kes,currency='KES',
     updated_by=excluded.updated_by,updated_at=now();
   insert into public.platform_pricing_history(pricing_key,previous_amount_kes,new_amount_kes,changed_by,reason)
   values(p_price_key,v_previous,p_amount_kes,p_founder_id,left(coalesce(p_reason,''),500));
 end if;
 if p_price_key in ('institution_monthly_subscription','institution_annual_subscription') then
  insert into public.institution_fee_catalog(fee_key,name,description,fee_type,amount_kes,is_active,is_required,created_by,updated_by,updated_at)
  values(p_price_key,case when p_price_key='institution_monthly_subscription' then 'Institution monthly subscription' else 'Institution annual subscription' end,
   'Founder-approved institution workspace subscription',case when p_price_key='institution_monthly_subscription' then 'monthly_platform' else 'annual_platform' end,
   p_amount_kes,true,true,p_founder_id,p_founder_id,now())
  on conflict(fee_key) do update set amount_kes=excluded.amount_kes,is_active=true,is_required=true,updated_by=p_founder_id,updated_at=now();
 end if;
 return jsonb_build_object('success',true,'price_key',p_price_key,'amount_kes',p_amount_kes,'status','approved');
end; $function$
;
revoke all on function public.set_commercial_price(text,numeric,uuid,text) from public,anon,authenticated;
grant execute on function public.set_commercial_price(text,numeric,uuid,text) to service_role;
