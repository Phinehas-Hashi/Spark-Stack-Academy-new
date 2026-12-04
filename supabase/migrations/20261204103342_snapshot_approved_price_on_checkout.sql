-- Preserve the price approved when the checkout was created.
-- A later Founder price change must not invalidate a payment already in flight.
create or replace function private.validate_approved_price_on_payment_settlement()
returns trigger language plpgsql set search_path=pg_catalog,public as $$
declare v_snapshot numeric(12,2); v_key text; v_approved_at text;
begin
 if new.status='succeeded' and new.order_type in ('assessment','certificate') then
  v_key:=new.metadata->>'price_key';
  v_approved_at:=new.metadata->>'price_approved_at';
  begin v_snapshot:=nullif(new.metadata->>'price_amount_kes','')::numeric;
  exception when invalid_text_representation then v_snapshot:=null; end;
  if v_key is null or v_approved_at is null or v_snapshot is null or v_snapshot<=0
     or round(v_snapshot,2)<>round(new.amount_kes,2) then
   raise exception 'Payment is missing a valid Founder-approved price snapshot';
  end if;
 end if;
 return new;
end; $$;
