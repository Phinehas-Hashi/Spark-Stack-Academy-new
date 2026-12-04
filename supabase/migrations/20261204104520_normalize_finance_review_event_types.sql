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