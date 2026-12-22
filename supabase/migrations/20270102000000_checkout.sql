-- Milestone 4: checkout. A signed-in customer places an order for a plan; the database works out the price
-- (commission from vendor_terms, on the food only), schedules each meal on the kitchen's delivery days and
-- holds those slots while the customer pays on Stripe Checkout. Stripe's webhook then marks it paid
-- (mark_order_paid) or, if the checkout expires, cancels it (cancel_unpaid_order).
--
-- Ledger sign convention (kitchen's point of view, sums to what the kitchen is owed): charge +total,
-- application_fee -commission, refund -amount, application_fee_refund +amount, dispute -amount, payout -amount.

-- How long an unpaid checkout holds its meal slots. Stripe Checkout sessions expire after 30 minutes at least.
alter table public.platform_settings
  add column checkout_hold_minutes smallint not null default 35 check (checkout_hold_minutes between 31 and 1440);

-- Meals that take a slot on a kitchen's day: everything not skipped, failed or cancelled, from orders that are
-- paid or still inside their checkout hold.
create function public.meals_booked(p_vendor uuid, p_day date)
returns table (meals bigint, orders bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select count(*), count(distinct d.order_id)
  from public.deliveries d
  join public.orders o on o.id = d.order_id
  cross join public.platform_settings s
  where d.vendor_id = p_vendor and d.deliver_on = p_day
    and d.status in ('scheduled', 'out_for_delivery', 'delivered')
    and (o.status in ('awaiting_kitchen', 'active', 'paused', 'completed')
         or (o.status = 'pending_payment' and o.created_at > now() - make_interval(mins => s.checkout_hold_minutes)));
$$;
revoke execute on function public.meals_booked(uuid, date) from public, anon, authenticated;
grant execute on function public.meals_booked(uuid, date) to service_role;

-- The days a plan's meals would be delivered, starting on or after p_from: the kitchen's delivery days, not
-- closed, at least change_cutoff_hours before the window opens, with room under the kitchen's daily capacity
-- and (during its new-kitchen period) its daily order limit. Looks up to 120 days ahead. Fewer rows than meals
-- means the plan cannot be scheduled.
create function public.schedule_meals(p_vendor uuid, p_meals integer, p_from date)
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
  v_found integer := 0;
  r record;
  b record;
begin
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

  while v_found < p_meals and v_day < greatest(p_from, v_now::date) + 120 loop
    select dd.window_start, dd.window_end into r
    from public.vendor_delivery_days dd
    where dd.vendor_id = p_vendor and dd.weekday = extract(isodow from v_day);
    if found
       and v_day + r.window_start - make_interval(hours => v_cutoff) > v_now
       and not exists (select 1 from public.vendor_closed_dates c where c.vendor_id = p_vendor and c.closed_on = v_day)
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
revoke execute on function public.schedule_meals(uuid, integer, date) from public, anon, authenticated;
grant execute on function public.schedule_meals(uuid, integer, date) to service_role;

-- What the customer would pay and when meals would come, before they commit. Anyone can ask: only public
-- prices and dates come back.
create function public.checkout_preview(p_plan uuid, p_starts_on date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_plan public.plans;
  v_vendor public.vendors;
  v_days date[];
begin
  select * into v_plan from public.plans where id = p_plan and active and deleted_at is null;
  if not found then return null; end if;
  select * into v_vendor from public.vendors where id = v_plan.vendor_id;
  if not public.vendor_is_listed(v_vendor) then return null; end if;
  select array_agg(s.deliver_on order by s.deliver_on) into v_days
  from public.schedule_meals(v_vendor.id, v_plan.meals, p_starts_on) s;
  return jsonb_build_object(
    'subtotal_cents', v_plan.price_cents,
    'delivery_fee_cents', v_vendor.delivery_fee_cents * v_plan.meals,
    'total_cents', v_plan.price_cents + v_vendor.delivery_fee_cents * v_plan.meals,
    'min_order_cents', v_vendor.min_order_cents,
    'days', coalesce(to_jsonb(v_days), '[]'),
    'can_schedule', coalesce(array_length(v_days, 1), 0) = v_plan.meals
  );
end;
$$;
revoke execute on function public.checkout_preview(uuid, date) from public;
grant execute on function public.checkout_preview(uuid, date) to anon, authenticated;

-- Places an unpaid order for the signed-in customer and holds its meal slots. Returns the order id.
-- Errors (P0001) carry a message fit to show the customer.
create function public.place_order(
  p_plan uuid,
  p_customer_name text,
  p_phone text,
  p_city text,
  p_address text,
  p_notes text,
  p_starts_on date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_plan public.plans;
  v_vendor public.vendors;
  v_bps integer;
  v_fee integer;
  v_order uuid;
  v_scheduled integer;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select * into v_plan from public.plans where id = p_plan and active and deleted_at is null;
  if not found then
    raise exception 'This plan is no longer available.' using errcode = 'P0001';
  end if;
  -- Lock the kitchen so two checkouts cannot take the last slot of a day at once.
  select * into v_vendor from public.vendors where id = v_plan.vendor_id for update;
  if not public.vendor_is_listed(v_vendor) then
    raise exception 'This kitchen is not taking orders right now.' using errcode = 'P0001';
  end if;
  if v_vendor.owner_id = v_uid then
    raise exception 'You cannot order from your own kitchen.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.vendor_zones z where z.vendor_id = v_vendor.id and z.city = p_city) then
    raise exception 'This kitchen does not deliver to that city.' using errcode = 'P0001';
  end if;
  if v_plan.price_cents < v_vendor.min_order_cents then
    raise exception 'This plan is below the kitchen''s minimum order.' using errcode = 'P0001';
  end if;
  if p_starts_on is null or p_starts_on > (now() at time zone 'America/Vancouver')::date + 60 then
    raise exception 'Pick a start date within the next 60 days.' using errcode = 'P0001';
  end if;
  -- An unpaid checkout holds slots: limit how many one person can hold at once.
  if (select count(*) from public.orders o cross join public.platform_settings s
      where o.customer_id = v_uid and o.status = 'pending_payment'
        and o.created_at > now() - make_interval(mins => s.checkout_hold_minutes)) >= 3 then
    raise exception 'You have unfinished checkouts. Please finish or wait a little before starting another.'
      using errcode = 'P0001';
  end if;

  -- The rate in force (as vendor_terms() gives it, which only owners and admins may call): the kitchen's own
  -- rate, else the platform default. Copied onto the order so later changes never touch it.
  select coalesce(v_vendor.commission_bps, s.default_commission_bps) into v_bps from public.platform_settings s;
  v_fee := v_vendor.delivery_fee_cents * v_plan.meals;

  insert into public.orders (customer_id, vendor_id, plan_id, plan_name, plan_kind, what_is_in_a_meal, meals,
    customer_name, delivery_phone, delivery_city, delivery_address, delivery_notes, starts_on,
    subtotal_cents, delivery_fee_cents, total_cents, commission_bps, commission_cents)
  values (v_uid, v_vendor.id, v_plan.id, v_plan.name, v_plan.kind, v_plan.what_is_in_a_meal, v_plan.meals,
    trim(p_customer_name), p_phone, p_city, trim(p_address), nullif(trim(p_notes), ''), p_starts_on,
    v_plan.price_cents, v_fee, v_plan.price_cents + v_fee, v_bps,
    -- Commission on the food only, rounded to the nearest cent.
    round(v_plan.price_cents::numeric * v_bps / 10000)::integer)
  returning id into v_order;

  insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end)
  select v_order, v_vendor.id, s.deliver_on, s.window_start, s.window_end
  from public.schedule_meals(v_vendor.id, v_plan.meals, p_starts_on) s;
  get diagnostics v_scheduled = row_count;
  if v_scheduled < v_plan.meals then
    raise exception 'The kitchen is full for those dates. Try a later start date.' using errcode = 'P0001';
  end if;

  update public.orders set starts_on = (select min(deliver_on) from public.deliveries where order_id = v_order)
  where id = v_order;

  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (v_uid, 'order.placed', 'orders', v_order::text,
          jsonb_build_object('vendor_id', v_vendor.id, 'plan_id', v_plan.id));
  return v_order;
end;
$$;
revoke execute on function public.place_order(uuid, text, text, text, text, text, date) from public, anon;
grant execute on function public.place_order(uuid, text, text, text, text, text, date) to authenticated;

-- What the server needs to open Stripe Checkout for an order the signed-in customer just placed.
create function public.checkout_details(p_order uuid)
returns table (
  order_id uuid, code text, kitchen_name text, kitchen_slug text, stripe_account_id text, plan_name text,
  meals smallint, subtotal_cents integer, delivery_fee_cents integer, total_cents integer,
  commission_cents integer, created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.code, v.business_name, v.slug, v.stripe_account_id, o.plan_name, o.meals, o.subtotal_cents,
         o.delivery_fee_cents, o.total_cents, o.commission_cents, o.created_at
  from public.orders o join public.vendors v on v.id = o.vendor_id
  where o.id = p_order and o.customer_id = (select auth.uid()) and o.status = 'pending_payment';
$$;
revoke execute on function public.checkout_details(uuid) from public, anon;
grant execute on function public.checkout_details(uuid) to authenticated;

-- Webhook (service role): the customer paid. Safe to run twice. Records the charge and the platform's fee.
create function public.mark_order_paid(
  p_order uuid,
  p_session text,
  p_payment_intent text,
  p_charge text,
  p_amount integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.orders;
begin
  select * into v from public.orders where id = p_order for update;
  if not found then
    raise exception 'Unknown order %', p_order using errcode = 'P0002';
  end if;
  if v.paid_at is not null then
    return false; -- already recorded
  end if;
  if p_amount <> v.total_cents then
    raise exception 'Paid amount % does not match order total %', p_amount, v.total_cents using errcode = 'P0001';
  end if;
  -- Paid after the hold lapsed (or after an expiry was processed): still take the order, the kitchen decides.
  update public.orders
  set status = 'awaiting_kitchen', paid_at = now(), stripe_checkout_session_id = p_session,
      stripe_payment_intent_id = p_payment_intent, updated_at = now()
  where id = p_order;
  update public.deliveries set status = 'scheduled', updated_at = now()
  where order_id = p_order and status = 'cancelled' and v.status = 'cancelled';

  insert into public.ledger_entries (vendor_id, order_id, kind, amount_cents, stripe_object_id, note)
  values (v.vendor_id, v.id, 'charge', v.total_cents, p_charge, 'Order ' || v.code),
         (v.vendor_id, v.id, 'application_fee', -v.commission_cents, p_charge, 'Commission on order ' || v.code)
  on conflict (kind, stripe_object_id) do nothing;
  insert into public.audit_log (action, target_table, target_id, metadata)
  values ('order.paid', 'orders', v.id::text, jsonb_build_object('session', p_session));
  return true;
end;
$$;

-- Webhook (service role): the checkout expired unpaid. Frees the slots. Safe to run twice.
create function public.cancel_unpaid_order(p_order uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.orders set status = 'cancelled', updated_at = now()
  where id = p_order and status = 'pending_payment';
  if not found then return false; end if;
  update public.deliveries set status = 'cancelled', updated_at = now() where order_id = p_order;
  return true;
end;
$$;

-- Webhook (service role): a refund on an order's charge (p_refund), or the commission returned with it
-- (p_fee_refund, an application fee refund); either may be null. p_refunded_total is the charge's total refunded so
-- far (Stripe's amount_refunded), so replays and partial refunds both add up. Each refund is recorded once.
create function public.record_refund(
  p_payment_intent text,
  p_refund text,
  p_amount integer,
  p_fee_refund text,
  p_fee_amount integer,
  p_refunded_total integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.orders;
begin
  select * into v from public.orders where stripe_payment_intent_id = p_payment_intent for update;
  if not found then return false; end if;
  if p_refund is not null then
    insert into public.ledger_entries (vendor_id, order_id, kind, amount_cents, stripe_object_id, note)
    values (v.vendor_id, v.id, 'refund', -p_amount, p_refund, 'Refund on order ' || v.code)
    on conflict (kind, stripe_object_id) do nothing;
  end if;
  if p_fee_refund is not null and p_fee_amount > 0 then
    insert into public.ledger_entries (vendor_id, order_id, kind, amount_cents, stripe_object_id, note)
    values (v.vendor_id, v.id, 'application_fee_refund', p_fee_amount, p_fee_refund,
            'Commission returned on order ' || v.code)
    on conflict (kind, stripe_object_id) do nothing;
  end if;
  update public.orders set refunded_cents = least(greatest(refunded_cents, p_refunded_total), total_cents),
    updated_at = now()
  where id = v.id;
  return true;
end;
$$;

-- Webhook (service role): a chargeback opened on an order's charge.
create function public.record_dispute(p_payment_intent text, p_dispute text, p_amount integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.orders;
begin
  select * into v from public.orders where stripe_payment_intent_id = p_payment_intent;
  if not found then return false; end if;
  insert into public.ledger_entries (vendor_id, order_id, kind, amount_cents, stripe_object_id, note)
  values (v.vendor_id, v.id, 'dispute', -p_amount, p_dispute, 'Chargeback on order ' || v.code)
  on conflict (kind, stripe_object_id) do nothing;
  insert into public.audit_log (action, target_table, target_id, metadata)
  values ('order.disputed', 'orders', v.id::text, jsonb_build_object('dispute', p_dispute));
  return true;
end;
$$;

revoke execute on function public.mark_order_paid(uuid, text, text, text, integer) from public, anon, authenticated;
revoke execute on function public.cancel_unpaid_order(uuid) from public, anon, authenticated;
revoke execute on function public.record_refund(text, text, integer, text, integer, integer) from public, anon, authenticated;
revoke execute on function public.record_dispute(text, text, integer) from public, anon, authenticated;
grant execute on function public.mark_order_paid(uuid, text, text, text, integer) to service_role;
grant execute on function public.cancel_unpaid_order(uuid) to service_role;
grant execute on function public.record_refund(text, text, integer, text, integer, integer) to service_role;
grant execute on function public.record_dispute(text, text, integer) to service_role;
