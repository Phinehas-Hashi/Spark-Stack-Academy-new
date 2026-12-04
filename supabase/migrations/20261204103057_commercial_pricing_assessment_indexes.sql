create index if not exists commercial_price_catalogue_stream_idx on public.commercial_price_catalogue(revenue_stream_key,status);
create index if not exists commercial_price_catalogue_approved_by_idx on public.commercial_price_catalogue(approved_by);
create index if not exists commercial_price_history_key_created_idx on public.commercial_price_history(price_key,created_at desc);
create index if not exists commercial_price_history_changed_by_idx on public.commercial_price_history(changed_by);
create index if not exists assessment_access_grants_quiz_idx on public.assessment_access_grants(quiz_id);
create index if not exists assessment_access_grants_price_key_idx on public.assessment_access_grants(price_key);
create index if not exists quiz_attempts_access_grant_idx on public.quiz_attempts(assessment_access_grant_id) where assessment_access_grant_id is not null;
create index if not exists quizzes_pricing_key_idx on public.quizzes(pricing_key) where pricing_key is not null;
