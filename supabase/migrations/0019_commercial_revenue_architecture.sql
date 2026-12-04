-- Commercial revenue architecture v1.
-- Every revenue stream starts proposed and disabled. Activation requires Founder action.
create table if not exists public.commercial_revenue_streams (
  stream_key text primary key check (stream_key ~ '^[a-z0-9_]{3,80}$'),
  name text not null,
  category text not null check (category in ('b2c','b2b','b2b2c','saas')),
  phase text not null check (phase in ('core','growth','expansion')),
  description text not null default '',
  status text not null default 'proposed' check (status in ('proposed','approved','active','paused')),
  enabled boolean not null default false,
  requires_founder_approval boolean not null default true,
  configuration jsonb not null default '{}'::jsonb,
  approval_note text,
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (enabled = false or (status = 'active' and approved_by is not null and approved_at is not null))
);

create table if not exists public.commercial_approval_events (
  id uuid primary key default gen_random_uuid(),
  stream_key text not null references public.commercial_revenue_streams(stream_key) on delete restrict,
  actor_profile_id uuid references public.profiles(id),
  event_type text not null check (event_type in ('created','approved','activated','paused','reopened')),
  previous_status text,
  new_status text not null,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists commercial_revenue_streams_phase_status_idx
  on public.commercial_revenue_streams(phase,status);
create index if not exists commercial_approval_events_stream_created_idx
  on public.commercial_approval_events(stream_key,created_at desc);

alter table public.commercial_revenue_streams enable row level security;
alter table public.commercial_approval_events enable row level security;
revoke all on public.commercial_revenue_streams from anon, authenticated;
revoke all on public.commercial_approval_events from anon, authenticated;
grant all on public.commercial_revenue_streams to service_role;
grant all on public.commercial_approval_events to service_role;

insert into public.commercial_revenue_streams
(stream_key,name,category,phase,description,status,enabled,requires_founder_approval,configuration)
values
('individual_course_sales','Individual course sales','b2c','core','Paid courses supplied by independent instructors, the Academy or approved institutions. Institution settlements remain separate.','proposed',false,true,'{"pricing_requires_founder_approval":true,"instructor_split":{"academy_percent":25,"instructor_percent":75}}'::jsonb),
('premium_learner_memberships','Premium learner memberships','b2c','core','Optional recurring learner memberships and premium learning benefits.','proposed',false,true,'{"pricing_requires_founder_approval":true}'::jsonb),
('assessments_examinations','Assessments and examinations','b2c','core','Skills assessments, course examinations and supervised examination services.','proposed',false,true,'{"pricing_requires_founder_approval":true,"payment_never_guarantees_pass":true}'::jsonb),
('certificates_verification','Certificates and verification','b2c','core','Credential issuance, physical fulfilment, replacement and verification services.','proposed',false,true,'{"pricing_requires_founder_approval":true,"earned_credentials_not_pay_to_pass":true}'::jsonb),
('institution_subscriptions','Institution subscriptions','b2b','core','Subscription access to isolated institution workspaces and approved institutional features.','proposed',false,true,'{"pricing_requires_founder_approval":true,"trial_days":14}'::jsonb),
('corporate_training_contracts','Corporate training contracts','b2b','growth','Custom employee training, professional development and organisational learning programmes.','proposed',false,true,'{"quotation_and_contract_required":true}'::jsonb),
('enterprise_services_integrations','Enterprise services and integrations','b2b','growth','Implementation, migration, custom integrations, onboarding and dedicated support.','proposed',false,true,'{"statement_of_work_required":true}'::jsonb),
('learning_technology_licensing','Learning technology licensing','saas','growth','Licensing selected Academy learning, assessment and administration technology to external organisations.','proposed',false,true,'{"licence_agreement_required":true}'::jsonb),
('digital_learning_marketplace','Digital learning marketplace','b2c','growth','Approved digital learning resources, templates, workbooks and creator products.','proposed',false,true,'{"creator_terms_required":true,"commission_requires_founder_approval":true}'::jsonb),
('events_workshops_bootcamps','Events workshops and bootcamps','b2c','growth','Paid online, physical and hybrid workshops, bootcamps, seminars and conferences.','proposed',false,true,'{"pricing_requires_founder_approval":true}'::jsonb),
('employer_recruitment_partnerships','Employer and recruitment partnerships','b2b2c','expansion','Employer-paid recruitment campaigns, talent matching, sponsored assessments and training.','proposed',false,true,'{"candidate_consent_required":true,"job_access_not_pay_to_apply":true}'::jsonb),
('sponsorships_grants','Sponsorships and grants','b2b2c','expansion','Corporate sponsorships, scholarships, educational grants and sponsored programmes.','proposed',false,true,'{"written_agreement_and_reporting_required":true}'::jsonb)
on conflict (stream_key) do nothing;

insert into public.commercial_approval_events(stream_key,event_type,new_status,note)
select stream_key,'created','proposed','Initial commercial model registration; not approved for commercial activation.'
from public.commercial_revenue_streams
where not exists (
  select 1 from public.commercial_approval_events e
  where e.stream_key=commercial_revenue_streams.stream_key
);

insert into public.commercial_settings(setting_key,value,description)
values (
  'institution_transaction_fee',
  '{"enabled":false,"rate_percent":0,"proposed_rate_percent":2,"requires_founder_approval":true}'::jsonb,
  'Institution transaction fee is not approved and must remain disabled. The proposed 2% rate is recorded for reference only.'
)
on conflict (setting_key) do update
set value = jsonb_set(
  jsonb_set(commercial_settings.value,'{enabled}','false'::jsonb,true),
  '{requires_founder_approval}','true'::jsonb,true
),
description = excluded.description,
updated_at = now();
