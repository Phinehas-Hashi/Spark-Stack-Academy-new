-- Integration contract for duplicate-attempt indexes and atomic course guards.
do $$
declare
  v_constraint text;
begin
  if (select count(*) from public.payment_transactions
      where payer_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
        and course_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
        and status in ('initiated', 'pending')) <> 2 then
    raise exception 'Legacy unresolved attempts were not preserved';
  end if;

  if not exists (
    select 1 from private.mpesa_course_checkout_guards
    where payer_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and course_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  ) then
    raise exception 'Migration did not seed a guard for legacy open attempts';
  end if;

  begin
    insert into public.payment_transactions
      (payer_id, course_id, provider, order_type, status, provider_checkout_id)
    values
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
       'mpesa', 'course', 'pending', 'new-checkout-blocked');
    raise exception 'Duplicate unresolved course checkout was unexpectedly accepted';
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint <> 'mpesa_course_checkout_guard_unique' then
      raise exception 'Unexpected uniqueness constraint: %', v_constraint;
    end if;
  end;

  update public.payment_transactions
  set status = 'failed'
  where id = '11111111-1111-4111-8111-111111111111';

  if not exists (
    select 1 from private.mpesa_course_checkout_guards
    where payer_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and course_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  ) then
    raise exception 'Guard released while another legacy attempt remained open';
  end if;

  update public.payment_transactions
  set status = 'cancelled'
  where id = '22222222-2222-4222-8222-222222222222';

  if exists (
    select 1 from private.mpesa_course_checkout_guards
    where payer_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and course_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  ) then
    raise exception 'Guard was not released after all legacy attempts became terminal';
  end if;

  insert into public.payment_transactions
    (payer_id, course_id, provider, order_type, status, provider_checkout_id)
  values
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
     'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
     'mpesa', 'course', 'pending', null);

  begin
    insert into public.payment_transactions
      (payer_id, course_id, provider, order_type, status, provider_checkout_id)
    values
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
       'mpesa', 'course', 'initiated', 'second-new-checkout-blocked');
    raise exception 'Second checkout was unexpectedly accepted';
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint <> 'mpesa_course_checkout_guard_unique' then
      raise exception 'Unexpected uniqueness constraint on fresh attempt: %', v_constraint;
    end if;
  end;

  update public.payment_transactions
  set status = 'succeeded'
  where payer_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    and course_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    and provider = 'mpesa'
    and order_type = 'course'
    and status = 'pending';

  if exists (
    select 1 from private.mpesa_course_checkout_guards
    where payer_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and course_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  ) then
    raise exception 'Guard was not released after successful terminal transition';
  end if;
end;
$$;
