
create table if not exists public.payment_refund_events(
 id uuid primary key default gen_random_uuid(), refund_request_id uuid not null references public.payment_refund_requests(id),
 actor_profile_id uuid references public.profiles(id), event_type text not null check(event_type in ('requested','approved','rejected','processing','paid','failed')),
 previous_status text, new_status text not null, note text not null default '', provider_reference text,
 refund_transaction_id uuid references public.payment_transactions(id), created_at timestamptz not null default now()
);
alter table public.payment_refund_events enable row level security;
revoke all on public.payment_refund_events from anon,authenticated;
grant all on public.payment_refund_events to service_role;
drop trigger if exists payment_refund_events_append_only on public.payment_refund_events;
create trigger payment_refund_events_append_only before update or delete on public.payment_refund_events for each row execute function private.prevent_financial_audit_mutation();
CREATE OR REPLACE FUNCTION private.request_payment_refund(p_payment_transaction_id uuid, p_payer_id uuid, p_amount_kes numeric, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_payment public.payment_transactions%rowtype; v_reserved numeric(12,2); v_id uuid;
begin
 select * into v_payment from public.payment_transactions where id=p_payment_transaction_id for update;
 if not found or v_payment.payer_id<>p_payer_id or v_payment.status<>'succeeded' then raise exception 'Only your successful payment can be refunded'; end if;
 if p_amount_kes is null or p_amount_kes<=0 or length(trim(coalesce(p_reason,'')))<10 then raise exception 'Enter a valid refund amount and reason'; end if;
 select coalesce(sum(amount_kes),0) into v_reserved from public.payment_refund_requests
 where payment_transaction_id=v_payment.id and status not in ('rejected','failed');
 if round(v_payment.refunded_amount_kes+v_reserved+p_amount_kes,2)>round(v_payment.amount_kes,2) then raise exception 'Refund amount exceeds the remaining refundable balance'; end if;
 insert into public.payment_refund_requests(payment_transaction_id,payer_id,amount_kes,reason,status)
 values(v_payment.id,p_payer_id,p_amount_kes,left(trim(p_reason),1000),'requested') returning id into v_id;
 insert into public.payment_refund_events(refund_request_id,actor_profile_id,event_type,previous_status,new_status,note)
 values(v_id,p_payer_id,'requested',null,'requested',left(trim(p_reason),500));
 return jsonb_build_object('success',true,'refund_request_id',v_id,'status','requested');
end; $function$
;
CREATE OR REPLACE FUNCTION private.review_payment_refund(p_refund_request_id uuid, p_actor_id uuid, p_action text, p_note text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_refund public.payment_refund_requests%rowtype; v_next text; v_event text;
begin
 select * into v_refund from public.payment_refund_requests where id=p_refund_request_id for update;
 if not found then raise exception 'Refund request not found'; end if;
 if p_action='approve' and v_refund.status='requested' then v_next:='approved';
 elsif p_action='reject' and v_refund.status='requested' then v_next:='rejected';
 elsif p_action='processing' and v_refund.status='approved' then v_next:='processing';
 else raise exception 'Refund status transition is not allowed'; end if;
 v_event:=case when p_action='approve' then 'approved' when p_action='reject' then 'rejected' else p_action end;
 update public.payment_refund_requests set status=v_next,reviewer_id=p_actor_id,reviewed_at=now(),reviewer_note=left(coalesce(p_note,''),500),updated_at=now() where id=v_refund.id;
 insert into public.payment_refund_events(refund_request_id,actor_profile_id,event_type,previous_status,new_status,note)
 values(v_refund.id,p_actor_id,v_event,v_refund.status,v_next,left(coalesce(p_note,''),500));
 return jsonb_build_object('success',true,'status',v_next);
end; $function$
;
CREATE OR REPLACE FUNCTION private.review_instructor_payout(p_payout_request_id uuid, p_actor_id uuid, p_action text, p_note text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_payout public.instructor_payout_requests%rowtype; v_next text; v_event text;
begin
 select * into v_payout from public.instructor_payout_requests where id=p_payout_request_id for update;
 if not found then raise exception 'Payout request not found'; end if;
 if p_action='approve' and v_payout.status in ('requested','under_review') then v_next:='approved';
 elsif p_action='reject' and v_payout.status in ('requested','under_review') then v_next:='rejected';
 elsif p_action='processing' and v_payout.status='approved' then v_next:='processing';
 else raise exception 'Payout status transition is not allowed'; end if;
 v_event:=case when p_action='approve' then 'approved' when p_action='reject' then 'rejected' else p_action end;
 update public.instructor_payout_requests set status=v_next,reviewed_by=p_actor_id,reviewed_at=now() where id=v_payout.id;
 insert into public.instructor_payout_events(payout_request_id,actor_profile_id,event_type,previous_status,new_status,note)
 values(v_payout.id,p_actor_id,v_event,v_payout.status,v_next,left(coalesce(p_note,''),500));
 return jsonb_build_object('success',true,'status',v_next);
end; $function$
;
CREATE OR REPLACE FUNCTION private.request_instructor_payout(p_instructor_id uuid, p_mpesa_phone text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_earned numeric(12,2); v_adjustments numeric(12,2); v_reserved numeric(12,2); v_available numeric(12,2); v_id uuid; v_end date:=current_date; v_start date:=current_date-13;
begin
 if p_instructor_id is null or p_mpesa_phone !~ '^254[17][0-9]{8}$' then raise exception 'Invalid instructor payout request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_instructor_id::text,0));
 select coalesce(sum(instructor_amount_kes),0) into v_earned from public.instructor_ledger_entries where instructor_id=p_instructor_id;
 select coalesce(sum(amount_kes),0) into v_adjustments from public.instructor_ledger_adjustments where instructor_id=p_instructor_id;
 select coalesce(sum(amount_kes),0) into v_reserved from public.instructor_payout_requests where instructor_id=p_instructor_id and status in ('requested','under_review','approved','processing','paid');
 v_available:=floor(greatest(v_earned-v_adjustments-v_reserved,0)*100)/100;
 if v_available<=0 then raise exception 'No available instructor earnings to request'; end if;
 insert into public.instructor_payout_requests(instructor_id,period_start,period_end,amount_kes,payout_method,mpesa_phone,status)
 values(p_instructor_id,v_start,v_end,v_available,'mpesa',p_mpesa_phone,'requested') returning id into v_id;
 insert into public.instructor_payout_events(payout_request_id,actor_profile_id,event_type,previous_status,new_status,note)
 values(v_id,p_instructor_id,'requested',null,'requested','Biweekly earnings payout request submitted');
 return jsonb_build_object('success',true,'payout_request_id',v_id,'amount_kes',v_available);
end; $function$
;CREATE OR REPLACE FUNCTION public.request_payment_refund(p_payment_transaction_id uuid, p_payer_id uuid, p_amount_kes numeric, p_reason text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
 select private.request_payment_refund(p_payment_transaction_id,p_payer_id,p_amount_kes,p_reason);
$function$
;
CREATE OR REPLACE FUNCTION public.review_payment_refund(p_refund_request_id uuid, p_actor_id uuid, p_action text, p_note text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
 select private.review_payment_refund(p_refund_request_id,p_actor_id,p_action,p_note);
$function$
;
CREATE OR REPLACE FUNCTION public.review_instructor_payout(p_payout_request_id uuid, p_actor_id uuid, p_action text, p_note text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
 select private.review_instructor_payout(p_payout_request_id,p_actor_id,p_action,p_note);
$function$
;
revoke all on function public.request_payment_refund(uuid,uuid,numeric,text) from public,anon,authenticated;
revoke all on function public.review_payment_refund(uuid,uuid,text,text) from public,anon,authenticated;
revoke all on function public.review_instructor_payout(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.request_payment_refund(uuid,uuid,numeric,text) to service_role;
grant execute on function public.review_payment_refund(uuid,uuid,text,text) to service_role;
grant execute on function public.review_instructor_payout(uuid,uuid,text,text) to service_role;