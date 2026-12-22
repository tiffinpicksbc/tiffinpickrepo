-- Milestone 4: customers change their own orders. Founder decisions: changes and skips close
-- platform_settings.change_cutoff_hours (12) before a meal's window; cancelling refunds every meal not yet
-- delivered. Plans are prepaid packs of meals, so a skipped meal moves to the end, and a paused plan picks up
-- the meals it still owes when resumed.

-- Refund owed by a customer cancellation, and the Stripe refund that paid it (null until Stripe accepted it).
alter table public.orders
  add column cancel_refund_cents integer check (cancel_refund_cents >= 0),
  add column cancel_refund_id text,
  add column cancelled_at timestamptz;

-- A meal can still be changed: scheduled, and the cutoff before its window has not passed (Vancouver time).
create function public.meal_changeable(d public.deliveries)
returns boolean
language sql
stable
set search_path = ''
as $$
  select d.status = 'scheduled'
     and d.deliver_on + d.window_start - make_interval(hours => s.change_cutoff_hours)
         > (now() at time zone 'America/Vancouver')
  from public.platform_settings s;
$$;
grant execute on function public.meal_changeable(public.deliveries) to authenticated, service_role;

-- Meals the plan still owes: neither delivered, on the way, failed (handled as an issue) nor scheduled.
create function public.meals_owed(p_order uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select o.meals - (select count(*)::integer from public.deliveries d
                    where d.order_id = o.id and d.status in ('scheduled', 'out_for_delivery', 'delivered', 'failed'))
  from public.orders o where o.id = p_order;
$$;
revoke execute on function public.meals_owed(uuid) from public, anon, authenticated;
grant execute on function public.meals_owed(uuid) to service_role;

-- schedule_meals learns to avoid days an order already has a row for (a skipped day cannot be reused by the
-- same order: one row per order and day).
drop function public.schedule_meals(uuid, integer, date);
create function public.schedule_meals(p_vendor uuid, p_meals integer, p_from date, p_order uuid default null)
returns table (deliver_on date, window_start time, window_end time)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_capacity smallint;
  v_limit smallint;
  v_new_until date;
  v_cutoff integer;
  v_now timestamp := now() at time zone 'America/Vancouver';
  v_day date := greatest(p_from, (now() at time zone 'America/Vancouver')::date);
  v_end date := greatest(p_from, (now() at time zone 'America/Vancouver')::date) + 120;
  v_found integer := 0;
  r record;
  b record;
begin
  if p_meals <= 0 then return; end if;
  select v.daily_capacity,
         case when v.new_kitchen_daily_order_limit = 0 then null
              else coalesce(v.new_kitchen_daily_order_limit, s.default_new_kitchen_daily_order_limit) end,
         (v.first_approved_at at time zone 'America/Vancouver')::date
           + coalesce(v.new_kitchen_days, s.default_new_kitchen_days),
         s.change_cutoff_hours
    into v_capacity, v_limit, v_new_until, v_cutoff
  from public.vendors v cross join public.platform_settings s
  where v.id = p_vendor;
  if not found then return; end if;

  while v_found < p_meals and v_day < v_end loop
    select dd.window_start, dd.window_end into r
    from public.vendor_delivery_days dd
    where dd.vendor_id = p_vendor and dd.weekday = extract(isodow from v_day);
    if found
       and v_day + r.window_start - make_interval(hours => v_cutoff) > v_now
       and not exists (select 1 from public.vendor_closed_dates c where c.vendor_id = p_vendor and c.closed_on = v_day)
       and (p_order is null
            or not exists (select 1 from public.deliveries x where x.order_id = p_order and x.deliver_on = v_day))
    then
      select * into b from public.meals_booked(p_vendor, v_day);
      if (v_capacity is null or b.meals < v_capacity)
         and (v_limit is null or v_new_until is null or v_day >= v_new_until or b.orders < v_limit) then
        deliver_on := v_day; window_start := r.window_start; window_end := r.window_end;
        v_found := v_found + 1;
        return next;
      end if;
    end if;
    v_day := v_day + 1;
  end loop;
end;
$$;
revoke execute on function public.schedule_meals(uuid, integer, date, uuid) from public, anon, authenticated;
grant execute on function public.schedule_meals(uuid, integer, date, uuid) to service_role;

-- Schedules the meals an order still owes, from p_from on. Raises (P0001) when the kitchen has no room.
create function public.top_up_meals(p_order uuid, p_from date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.orders;
  v_owed integer := public.meals_owed(p_order);
  v_added integer;
begin
  select * into v from public.orders where id = p_order;
  if v_owed <= 0 then return 0; end if;
  -- Days this order already has a row for (a skipped meal, say) are left out by schedule_meals.
  insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end)
  select p_order, v.vendor_id, s.deliver_on, s.window_start, s.window_end
  from public.schedule_meals(v.vendor_id, v_owed, p_from, p_order) s;
  get diagnostics v_added = row_count;
  if v_added < v_owed then
    raise exception 'The kitchen has no room for the rest of your meals in the coming weeks. Please try again later or cancel for a refund.'
      using errcode = 'P0001';
  end if;
  return v_added;
end;
$$;
revoke execute on function public.top_up_meals(uuid, date) from public, anon, authenticated;
grant execute on function public.top_up_meals(uuid, date) to service_role;

-- Customer: skip one meal. It moves to the end of the plan.
create function public.skip_my_meal(p_delivery uuid)
returns date
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.deliveries;
  o public.orders;
  v_last date;
begin
  select * into d from public.deliveries where id = p_delivery for update;
  if not found then raise exception 'Meal not found' using errcode = 'P0002'; end if;
  select * into o from public.orders where id = d.order_id for update;
  if o.customer_id is distinct from (select auth.uid()) then
    raise exception 'Meal not found' using errcode = 'P0002';
  end if;
  if o.status not in ('awaiting_kitchen', 'active') then
    raise exception 'This order cannot be changed.' using errcode = 'P0001';
  end if;
  if not public.meal_changeable(d) then
    raise exception 'It is too late to skip this meal: changes close 12 hours before delivery.' using errcode = 'P0001';
  end if;
  update public.deliveries set status = 'skipped', updated_at = now() where id = d.id;
  select max(deliver_on) into v_last from public.deliveries where order_id = o.id;
  perform public.top_up_meals(o.id, v_last + 1);
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'order.meal_skipped', 'deliveries', d.id::text, jsonb_build_object('order_id', o.id));
  return (select max(deliver_on) from public.deliveries where order_id = o.id and status = 'scheduled');
end;
$$;

-- Customer: pause the plan. Every meal that can still be changed is skipped; resuming schedules them again.
create function public.pause_my_order(p_order uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  v_count integer;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.customer_id is distinct from (select auth.uid()) then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if o.status <> 'active' then
    raise exception 'Only an active plan can be paused.' using errcode = 'P0001';
  end if;
  update public.deliveries d set status = 'skipped', updated_at = now()
  where d.order_id = p_order and public.meal_changeable(d);
  get diagnostics v_count = row_count;
  update public.orders set status = 'paused', updated_at = now() where id = p_order;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'order.paused', 'orders', p_order::text, jsonb_build_object('meals', v_count));
  return v_count;
end;
$$;

-- Customer: resume a paused plan, meals starting on the kitchen's first open day from p_from.
create function public.resume_my_order(p_order uuid, p_from date)
returns date
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.customer_id is distinct from (select auth.uid()) then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if o.status <> 'paused' then
    raise exception 'This plan is not paused.' using errcode = 'P0001';
  end if;
  if p_from is null or p_from > (now() at time zone 'America/Vancouver')::date + 60 then
    raise exception 'Pick a date within the next 60 days.' using errcode = 'P0001';
  end if;
  -- Lock the kitchen, as checkout does, so capacity is checked one change at a time.
  perform 1 from public.vendors where id = o.vendor_id for update;
  update public.orders set status = 'active', updated_at = now() where id = p_order;
  perform public.top_up_meals(p_order, p_from);
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'order.resumed', 'orders', p_order::text, jsonb_build_object('from', p_from));
  return (select min(deliver_on) from public.deliveries where order_id = p_order and status = 'scheduled');
end;
$$;

-- What cancelling would refund now: every meal not yet delivered or on its way (founder decision), at the
-- order's price per meal (food and delivery). The whole total when no meal has gone out.
create function public.cancel_refund_cents(o public.orders)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when gone = 0 then o.total_cents
              else ((o.meals - gone)::numeric * o.total_cents / o.meals)::integer end
  from (select count(*)::integer as gone from public.deliveries d
        where d.order_id = o.id and d.status in ('out_for_delivery', 'delivered', 'failed')) g;
$$;
revoke execute on function public.cancel_refund_cents(public.orders) from public, anon;
grant execute on function public.cancel_refund_cents(public.orders) to authenticated, service_role;

-- Customer: cancel. Every meal not yet on its way is cancelled and the refund is recorded as owed; the server
-- then refunds it on Stripe and stores the refund id. Calling again for a cancelled order with a refund still
-- owed returns it again (to retry the Stripe call). Returns the refund owed and the payment to refund.
create function public.cancel_my_order(p_order uuid)
returns table (refund_cents integer, payment_intent text, refund_id text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.customer_id is distinct from (select auth.uid()) then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if o.status = 'cancelled' and o.cancelled_at is not null then
    return query select o.cancel_refund_cents, o.stripe_payment_intent_id, o.cancel_refund_id;
    return;
  end if;
  if o.status not in ('awaiting_kitchen', 'active', 'paused') then
    raise exception 'This order cannot be cancelled.' using errcode = 'P0001';
  end if;
  update public.orders
  set status = 'cancelled', cancelled_at = now(), updated_at = now(),
      cancel_refund_cents = least(public.cancel_refund_cents(o), o.total_cents - o.refunded_cents)
  where id = p_order
  returning * into o;
  update public.deliveries set status = 'cancelled', updated_at = now()
  where order_id = p_order and status in ('scheduled', 'skipped');
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'order.cancelled', 'orders', p_order::text,
          jsonb_build_object('refund_cents', o.cancel_refund_cents));
  return query select o.cancel_refund_cents, o.stripe_payment_intent_id, o.cancel_refund_id;
end;
$$;

revoke execute on function public.skip_my_meal(uuid) from public, anon;
revoke execute on function public.pause_my_order(uuid) from public, anon;
revoke execute on function public.resume_my_order(uuid, date) from public, anon;
revoke execute on function public.cancel_my_order(uuid) from public, anon;
grant execute on function public.skip_my_meal(uuid) to authenticated;
grant execute on function public.pause_my_order(uuid) to authenticated;
grant execute on function public.resume_my_order(uuid, date) to authenticated;
grant execute on function public.cancel_my_order(uuid) to authenticated;

-- My orders shows what can be changed and what cancelling would refund.
create or replace function public.my_order(p_order uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', o.id, 'code', o.code, 'status', o.status,
    'kitchen_name', v.business_name, 'kitchen_slug', v.slug, 'kitchen_phone', v.phone,
    'plan_name', o.plan_name, 'plan_kind', o.plan_kind, 'what_is_in_a_meal', o.what_is_in_a_meal,
    'meals', o.meals, 'starts_on', o.starts_on,
    'customer_name', o.customer_name, 'delivery_phone', o.delivery_phone, 'delivery_city', o.delivery_city,
    'delivery_address', o.delivery_address, 'delivery_notes', o.delivery_notes,
    'subtotal_cents', o.subtotal_cents, 'delivery_fee_cents', o.delivery_fee_cents, 'tax_cents', o.tax_cents,
    'total_cents', o.total_cents, 'refunded_cents', o.refunded_cents, 'paid_at', o.paid_at,
    'created_at', o.created_at,
    'refund_if_cancelled', case when o.status in ('awaiting_kitchen', 'active', 'paused')
                                then least(public.cancel_refund_cents(o), o.total_cents - o.refunded_cents) end,
    'cancel_refund_cents', o.cancel_refund_cents,
    'refund_pending', o.status = 'cancelled' and o.cancel_refund_cents > 0 and o.cancel_refund_id is null
                      and o.stripe_payment_intent_id is not null,
    'deliveries', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', d.id, 'deliver_on', d.deliver_on,
        'window_start', to_char(d.window_start, 'HH24:MI'), 'window_end', to_char(d.window_end, 'HH24:MI'),
        'status', d.status, 'failure_reason', d.failure_reason,
        'eta_from', d.eta_from, 'eta_to', d.eta_to, 'courier_name', d.courier_name,
        'delivered_at', d.delivered_at,
        'changeable', public.meal_changeable(d) and o.status in ('awaiting_kitchen', 'active'))
        order by d.deliver_on), '[]')
      from public.deliveries d where d.order_id = o.id)
  )
  from public.orders o
  join public.vendors v on v.id = o.vendor_id
  where o.id = p_order and o.customer_id = (select auth.uid()) and o.status <> 'pending_payment';
$$;
