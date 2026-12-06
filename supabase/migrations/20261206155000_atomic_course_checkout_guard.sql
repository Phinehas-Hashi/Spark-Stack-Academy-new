-- Serialize unresolved M-Pesa course checkouts per learner/course.
-- A durable guard row is used instead of a partial unique index on payment_transactions:
-- production already contains two unresolved attempts for one learner/course.
-- Existing attempts are preserved and collapse to one guard key.

create table if not exists private.mpesa_course_checkout_guards (
  payer_id uuid not null,
  course_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (payer_id, course_id)
);

revoke all on table private.mpesa_course_checkout_guards from public, anon, authenticated;
grant all on table private.mpesa_course_checkout_guards to service_role;

insert into private.mpesa_course_checkout_guards (payer_id, course_id)
select distinct payer_id, course_id
from public.payment_transactions
where provider = 'mpesa'
  and order_type = 'course'
  and status in ('initiated', 'pending')
  and payer_id is not null
  and course_id is not null
on conflict (payer_id, course_id) do nothing;

create or replace function private.claim_mpesa_course_checkout_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if new.provider = 'mpesa'
     and new.order_type = 'course'
     and new.status in ('initiated', 'pending')
     and new.payer_id is not null
     and new.course_id is not null then
    insert into private.mpesa_course_checkout_guards (payer_id, course_id)
    values (new.payer_id, new.course_id)
    on conflict (payer_id, course_id) do nothing;

    if not found then
      raise exception 'An unresolved M-Pesa course checkout already exists for this learner and course'
        using errcode = '23505',
              constraint = 'mpesa_course_checkout_guard_unique';
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.release_mpesa_course_checkout_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if old.provider = 'mpesa'
     and old.order_type = 'course'
     and old.status in ('initiated', 'pending')
     and new.status not in ('initiated', 'pending')
     and old.payer_id is not null
     and old.course_id is not null then
    -- Serialize terminal transitions for legacy duplicate attempts. Without
    -- this lock, two concurrent callbacks could each see the other open row
    -- and leave a stale guard behind. Recheck only after acquiring the lock.
    perform pg_advisory_xact_lock(
      hashtextextended(old.payer_id::text || ':' || old.course_id::text, 0)
    );

    if not exists (
      select 1 from public.payment_transactions p
      where p.provider = 'mpesa'
        and p.order_type = 'course'
        and p.status in ('initiated', 'pending')
        and p.payer_id = old.payer_id
        and p.course_id = old.course_id
        and p.id <> old.id
    ) then
      delete from private.mpesa_course_checkout_guards
      where payer_id = old.payer_id and course_id = old.course_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists payment_transactions_claim_mpesa_course_checkout_guard
  on public.payment_transactions;
create trigger payment_transactions_claim_mpesa_course_checkout_guard
before insert on public.payment_transactions
for each row execute function private.claim_mpesa_course_checkout_guard();

drop trigger if exists payment_transactions_release_mpesa_course_checkout_guard
  on public.payment_transactions;
create trigger payment_transactions_release_mpesa_course_checkout_guard
after update of status on public.payment_transactions
for each row
when (old.status is distinct from new.status)
execute function private.release_mpesa_course_checkout_guard();

revoke all on function private.claim_mpesa_course_checkout_guard() from public, anon, authenticated;
revoke all on function private.release_mpesa_course_checkout_guard() from public, anon, authenticated;

comment on table private.mpesa_course_checkout_guards is
  'One durable unresolved M-Pesa course checkout guard per learner/course. Existing duplicate payment rows are preserved.';
