-- Prevent concurrent unresolved Xdigitex course or membership checkouts.
-- Existing Daraja constraints and rows are not modified.
create unique index if not exists payment_transactions_one_open_xdigitex_course_uidx
  on public.payment_transactions(payer_id, course_id)
  where provider = 'xdigitex'
    and order_type = 'course'
    and status in ('initiated', 'pending');

create unique index if not exists payment_transactions_one_open_xdigitex_membership_uidx
  on public.payment_transactions(payer_id)
  where provider = 'xdigitex'
    and order_type = 'membership'
    and status in ('initiated', 'pending');
