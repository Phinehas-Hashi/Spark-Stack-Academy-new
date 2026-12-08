-- Central reusable XDigi Pay Link with customer receipt submission and Founder verification.
-- This migration is additive. It does not alter Daraja or historical direct-XDigi settlement.

create table if not exists public.xdigitex_paylink_claims (
  id uuid primary key default gen_random_uuid(),
  payment_transaction_id uuid not null unique references public.payment_transactions(id) on delete restrict,
  payer_id uuid not null references public.profiles(id) on delete restrict,
  provider_transaction_id text,
  receipt_storage_path text,
  receipt_original_filename text,
  receipt_mime_type text,
  receipt_size_bytes bigint,
  customer_note text not null default '',
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment','submitted','needs_information','approved','rejected')),
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  review_note text not null default '',
  verified_amount_kes numeric(12,2),
  verified_currency text,
  verified_provider_status text,
  provider_history_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint xdigitex_paylink_claim_reference_format
    check (provider_transaction_id is null or provider_transaction_id ~ '^[A-Za-z0-9_-]{4,100}$'),
  constraint xdigitex_paylink_claim_receipt_size
    check (receipt_size_bytes is null or receipt_size_bytes between 1 and 5242880),
  constraint xdigitex_paylink_claim_verified_amount
    check (verified_amount_kes is null or verified_amount_kes > 0)
);

create unique index if not exists xdigitex_paylink_provider_transaction_uidx
  on public.xdigitex_paylink_claims(provider_transaction_id)
  where provider_transaction_id is not null;

create index if not exists xdigitex_paylink_claims_status_created_idx
  on public.xdigitex_paylink_claims(status, created_at desc);

create index if not exists xdigitex_paylink_claims_payer_created_idx
  on public.xdigitex_paylink_claims(payer_id, created_at desc);

alter table public.xdigitex_paylink_claims enable row level security;
revoke all on public.xdigitex_paylink_claims from anon, authenticated;
grant all on public.xdigitex_paylink_claims to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'xdigitex-payment-receipts',
  'xdigitex-payment-receipts',
  false,
  5242880,
  array['image/jpeg','image/png','application/pdf']::text[]
)
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','application/pdf']::text[];

create or replace function private.review_xdigitex_paylink_claim(
  p_claim_id uuid,
  p_actor_id uuid,
  p_action text,
  p_note text,
  p_verified_amount_kes numeric default null,
  p_verified_currency text default null,
  p_verified_provider_status text default null
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_claim public.xdigitex_paylink_claims%rowtype;
  v_payment public.payment_transactions%rowtype;
  v_settlement jsonb;
  v_reference text;
  v_payload jsonb;
  v_actor_role text;
begin
  if p_action is null or p_action not in ('approve','reject','needs_information') then
    raise exception 'Invalid Pay Link review action';
  end if;
  select role::text into v_actor_role from public.profiles where id=p_actor_id and account_status='active';
  if v_actor_role is distinct from 'founder' then
    raise exception 'Founder authorization is required for Pay Link reconciliation';
  end if;
  if length(trim(coalesce(p_note,''))) < 8 then
    raise exception 'A review note of at least 8 characters is required';
  end if;

  select * into v_claim from public.xdigitex_paylink_claims
    where id=p_claim_id for update;
  if not found then raise exception 'Payment claim not found'; end if;
  if v_claim.status not in ('submitted','needs_information') then
    raise exception 'This payment claim is not awaiting review';
  end if;
  select * into v_payment from public.payment_transactions
    where id=v_claim.payment_transaction_id for update;
  if not found or v_payment.provider <> 'xdigitex' then
    raise exception 'Linked Academy payment was not found';
  end if;
  if v_payment.status not in ('initiated','pending') then
    raise exception 'Linked Academy payment is not awaiting settlement';
  end if;

  if p_action <> 'approve' then
    update public.xdigitex_paylink_claims set
      status=p_action, reviewed_by=p_actor_id, reviewed_at=now(),
      review_note=trim(p_note), updated_at=now()
    where id=p_claim_id;
    insert into public.audit_logs(actor_profile_id,action,resource_type,resource_id,metadata)
    values(p_actor_id,'xdigitex_paylink_claim_'||p_action,'xdigitex_paylink_claims',p_claim_id,
      jsonb_build_object('payment_transaction_id',v_payment.id,'note',trim(p_note)));
    return jsonb_build_object('status',p_action,'claim_id',p_claim_id);
  end if;

  v_reference := v_claim.provider_transaction_id;
  if v_reference is null or v_claim.receipt_storage_path is null then
    raise exception 'Transaction ID and receipt evidence are required';
  end if;
  if p_verified_provider_status is distinct from 'completed'
     or upper(coalesce(p_verified_currency,'')) <> 'KES'
     or p_verified_amount_kes is null
     or round(p_verified_amount_kes,2) <> round(v_payment.amount_kes,2) then
    raise exception 'Verified XDigi transaction status, KES currency and amount must match the Academy order';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('xdigitex-paylink:'||v_reference,0));
  if exists (
    select 1 from public.payment_transactions p
    where p.provider='xdigitex' and p.id<>v_payment.id
      and (p.provider_checkout_id=v_reference or p.provider_receipt=v_reference)
  ) then
    raise exception 'This XDigi transaction ID has already been used';
  end if;
  if exists (
    select 1 from public.xdigitex_paylink_claims c
    where c.provider_transaction_id=v_reference and c.id<>p_claim_id
  ) then
    raise exception 'This XDigi transaction ID has already been claimed';
  end if;

  update public.payment_transactions set
    provider_checkout_id=v_reference,
    provider_receipt=v_reference,
    status='pending',
    updated_at=now()
  where id=v_payment.id;

  v_payload := jsonb_build_object(
    'verification_mode','founder_manual_xdigitex_transaction_history',
    'provider','xdigitex',
    'provider_reference',v_reference,
    'amount',p_verified_amount_kes,
    'currency','KES',
    'status','completed',
    'verified_by',p_actor_id,
    'verified_at',now(),
    'receipt_storage_path',v_claim.receipt_storage_path,
    'review_note',trim(p_note)
  );

  if v_payment.order_type in ('digital_product','verification_plus') then
    v_settlement := private.process_xdigitex_extended_payment(
      v_reference,0,'Founder verified XDigi Pay Link transaction',
      p_verified_amount_kes,v_reference,v_payload
    );
  else
    v_settlement := private.process_xdigitex_payment(
      v_reference,0,'Founder verified XDigi Pay Link transaction',
      p_verified_amount_kes,v_reference,null,v_payload
    );
  end if;

  if coalesce(v_settlement->>'status','') not in ('succeeded','duplicate') then
    raise exception 'Verified payment could not be fulfilled: %',
      coalesce(v_settlement->>'reason',v_settlement->>'status','unknown');
  end if;

  update public.xdigitex_paylink_claims set
    status='approved',
    reviewed_by=p_actor_id,
    reviewed_at=now(),
    review_note=trim(p_note),
    verified_amount_kes=p_verified_amount_kes,
    verified_currency='KES',
    verified_provider_status='completed',
    provider_history_checked_at=now(),
    updated_at=now()
  where id=p_claim_id;

  insert into public.audit_logs(actor_profile_id,action,resource_type,resource_id,metadata)
  values(p_actor_id,'xdigitex_paylink_claim_approved','xdigitex_paylink_claims',p_claim_id,
    jsonb_build_object('payment_transaction_id',v_payment.id,'provider_transaction_id',v_reference,
      'amount_kes',p_verified_amount_kes,'settlement',v_settlement,'note',trim(p_note)));

  return jsonb_build_object('status','approved','claim_id',p_claim_id,
    'payment_id',v_payment.id,'settlement',v_settlement);
end;
$function$;

revoke all on function private.review_xdigitex_paylink_claim(uuid,uuid,text,text,numeric,text,text)
  from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.review_xdigitex_paylink_claim(uuid,uuid,text,text,numeric,text,text)
  to service_role;

comment on table public.xdigitex_paylink_claims is
  'Customer evidence and Founder reconciliation for payments collected through the reusable central XDigi Pay Link. Receipts alone never grant access.';

create or replace function public.review_xdigitex_paylink_claim(
  p_claim_id uuid,
  p_actor_id uuid,
  p_action text,
  p_note text,
  p_verified_amount_kes numeric default null,
  p_verified_currency text default null,
  p_verified_provider_status text default null
) returns jsonb
language sql
security invoker
set search_path = pg_catalog, private
as $wrapper$
  select private.review_xdigitex_paylink_claim(
    p_claim_id,p_actor_id,p_action,p_note,
    p_verified_amount_kes,p_verified_currency,p_verified_provider_status
  );
$wrapper$;

revoke all on function public.review_xdigitex_paylink_claim(uuid,uuid,text,text,numeric,text,text)
  from public, anon, authenticated;
grant execute on function public.review_xdigitex_paylink_claim(uuid,uuid,text,text,numeric,text,text)
  to service_role;
