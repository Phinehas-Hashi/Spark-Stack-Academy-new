alter table public.instructor_ledger_entries
  alter column commission_rate set default 0.25;

update public.commercial_settings
set value = jsonb_set(
  jsonb_set(
    jsonb_set(value, '{rate}', '0.25'::jsonb),
    '{academy_percent}', '25'::jsonb
  ),
  '{instructor_percent}', '75'::jsonb
),
description = 'Founder-controlled default marketplace commission: 25% Academy and 75% instructor. Historical ledger entries retain their original rate.',
updated_at = now()
where setting_key = 'marketplace_commission';