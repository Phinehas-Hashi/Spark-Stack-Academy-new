create unique index if not exists certificate_replacement_one_open_request
on public.certificate_replacement_requests(certificate_id)
where status='requested';

create unique index if not exists certificate_replacement_one_pending_payment
on public.payment_transactions((metadata->>'replacement_request_id'))
where order_type='certificate_replacement' and status in ('initiated','pending');
