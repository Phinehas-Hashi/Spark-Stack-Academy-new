-- Cover foreign keys added by Spark Verified completion with lookup indexes.
create index if not exists verification_records_founder_granted_by_idx
  on public.verification_records(founder_granted_by)
  where founder_granted_by is not null;

create index if not exists verification_plus_plans_updated_by_idx
  on public.verification_plus_plans(updated_by)
  where updated_by is not null;

create index if not exists verification_plus_subscriptions_payment_idx
  on public.verification_plus_subscriptions(payment_transaction_id)
  where payment_transaction_id is not null;

create index if not exists verification_plus_subscriptions_plan_idx
  on public.verification_plus_subscriptions(plan_key);
