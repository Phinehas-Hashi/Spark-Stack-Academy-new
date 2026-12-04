CREATE OR REPLACE FUNCTION public.request_instructor_payout(p_instructor_id uuid, p_mpesa_phone text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
 select private.request_instructor_payout(p_instructor_id,p_mpesa_phone);
$function$
;
CREATE OR REPLACE FUNCTION public.complete_instructor_payout(p_payout_request_id uuid, p_actor_id uuid, p_provider_reference text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
 select private.complete_instructor_payout(p_payout_request_id,p_actor_id,p_provider_reference);
$function$
;
CREATE OR REPLACE FUNCTION public.complete_payment_refund(p_refund_request_id uuid, p_actor_id uuid, p_provider_reference text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
 select private.complete_payment_refund(p_refund_request_id,p_actor_id,p_provider_reference);
$function$
;
CREATE OR REPLACE FUNCTION public.confirm_institution_course_order(p_order_id uuid, p_actor_id uuid, p_provider_reference text, p_settlement_amount numeric, p_evidence jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
 select private.confirm_institution_course_order(p_order_id,p_actor_id,p_provider_reference,p_settlement_amount,p_evidence);
$function$
;
revoke all on function public.request_instructor_payout(uuid,text) from public,anon,authenticated;
revoke all on function public.complete_instructor_payout(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.complete_payment_refund(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.confirm_institution_course_order(uuid,uuid,text,numeric,jsonb) from public,anon,authenticated;
grant execute on function public.request_instructor_payout(uuid,text) to service_role;
grant execute on function public.complete_instructor_payout(uuid,uuid,text) to service_role;
grant execute on function public.complete_payment_refund(uuid,uuid,text) to service_role;
grant execute on function public.confirm_institution_course_order(uuid,uuid,text,numeric,jsonb) to service_role;