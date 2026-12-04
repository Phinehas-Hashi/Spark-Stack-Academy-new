CREATE OR REPLACE FUNCTION private.validate_approved_price_on_payment_settlement()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare v_snapshot numeric(12,2); v_key text; v_approved_at text;
begin
 if new.status='succeeded' and new.order_type in ('assessment','certificate','certificate_replacement') then
  v_key:=new.metadata->>'price_key';
  v_approved_at:=new.metadata->>'price_approved_at';
  begin v_snapshot:=nullif(new.metadata->>'price_amount_kes','')::numeric;
  exception when invalid_text_representation then v_snapshot:=null; end;
  if v_key is null or v_approved_at is null or v_snapshot is null
     or v_snapshot<=0 or round(v_snapshot,2)<>round(new.amount_kes,2) then
   raise exception 'Payment is missing a valid Founder-approved price snapshot';
  end if;
 end if;
 return new;
end; $function$
;
revoke all on function private.validate_approved_price_on_payment_settlement() from public,anon,authenticated;
grant execute on function private.validate_approved_price_on_payment_settlement() to service_role;
