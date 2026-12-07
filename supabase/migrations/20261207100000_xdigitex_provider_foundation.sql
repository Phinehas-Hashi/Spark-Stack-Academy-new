-- Register Xdigitex as a separately controlled payment provider.
-- It remains disabled until provider-specific fulfilment and webhook reconciliation
-- have passed preview tests and merchant KYC is approved.
insert into public.commercial_settings(setting_key,value,description)
values (
  'payment_providers',
  '{"mpesa":{"enabled":false,"currency":"KES"},"xdigitex":{"enabled":false,"gateways":["card","mobile"],"currency":"KES"}}'::jsonb,
  'Provider activation remains disabled until credentials, merchant verification, callback validation and settlement tests are complete.'
)
on conflict (setting_key) do update
set value = jsonb_set(
  coalesce(public.commercial_settings.value,'{}'::jsonb),
  '{xdigitex}',
  '{"enabled":false,"gateways":["card","mobile"],"currency":"KES"}'::jsonb,
  true
),
description = excluded.description,
updated_at = now();
