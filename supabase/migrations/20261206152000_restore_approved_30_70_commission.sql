-- Restore the Founder-approved marketplace split of 30% Academy / 70% instructor.
-- This updates only the legacy 25/75 default; custom Founder settings and
-- all historical instructor ledger snapshots remain unchanged.

alter table public.instructor_ledger_entries
  alter column commission_rate set default 0.30;

update public.commercial_settings
set value = jsonb_set(
  jsonb_set(
    jsonb_set(value, '{rate}', '0.30'::jsonb),
    '{academy_percent}', '30'::jsonb
  ),
  '{instructor_percent}', '70'::jsonb
),
description = 'Founder-approved default marketplace commission: 30% Academy and 70% instructor. Historical ledger entries retain their original rate.',
updated_at = now()
where setting_key = 'marketplace_commission'
  and coalesce((value->>'rate')::numeric, -1) = 0.25
  and coalesce((value->>'academy_percent')::numeric, -1) = 25
  and coalesce((value->>'instructor_percent')::numeric, -1) = 75;
