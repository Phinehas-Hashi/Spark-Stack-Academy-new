create unique index if not exists institution_merchant_one_verified_per_org on public.institution_merchant_accounts(institution_id) where status='verified';
