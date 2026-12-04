create or replace function private.validate_approved_price_on_payment_settlement()
returns trigger language plpgsql set search_path=pg_catalog,public as $$
declare v_price numeric(12,2); v_status text; v_key text;
begin
 if new.status='succeeded' and new.order_type in ('assessment','certificate') then
  v_key:=new.metadata->>'price_key';
  select amount_kes,status into v_price,v_status from public.commercial_price_catalogue where price_key=v_key;
  if not found or v_status<>'approved' or v_price is null or round(v_price,2)<>round(new.amount_kes,2) then
   raise exception 'Payment does not match a currently Founder-approved catalogue price';
  end if;
 end if;
 return new;
end; $$;
drop trigger if exists payment_approved_price_guard on public.payment_transactions;
create trigger payment_approved_price_guard before update of status on public.payment_transactions
for each row execute function private.validate_approved_price_on_payment_settlement();
