-- Commission model, step 4 (founder, 2026-12-25): kitchens are paid every Monday, in advance, for that week's meals,
-- and a customer who cancels a plan still gets the meals of the week already paid to the kitchen. Each kitchen picks
-- how long that lasts: this week, or this week and next (vendors.cancel_notice_weeks, 1 or 2; blank = the default).
-- It is copied onto each plan order, so a later change never touches a placed order.

alter table public.platform_settings
  add column default_cancel_notice_weeks smallint not null default 1 check (default_cancel_notice_weeks between 1 and 2);
alter table public.vendors
  add column cancel_notice_weeks smallint check (cancel_notice_weeks between 1 and 2);
alter table public.orders
  add column cancel_notice_weeks smallint check (cancel_notice_weeks between 1 and 2),
  -- Set when a customer cancels with notice: the last day a meal is delivered. Later meals were refunded.
  add column cancel_ends_on date;

-- Owner: this week, or this week and next. Null = the default.
create function public.set_cancel_notice(p_vendor uuid, p_weeks integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.owns_vendor(p_vendor) then
    raise exception 'Not your kitchen' using errcode = '42501';
  end if;
  update public.vendors set cancel_notice_weeks = p_weeks where id = p_vendor;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (auth.uid(), 'set_cancel_notice', 'vendors', p_vendor::text, jsonb_build_object('weeks', p_weeks));
end;
$$;
revoke execute on function public.set_cancel_notice(uuid, integer) from public, anon;
grant execute on function public.set_cancel_notice(uuid, integer) to authenticated;

-- Copies the kitchen's notice onto each new plan order.
create function public.orders_apply_notice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.plan_id is not null and new.status = 'pending_payment' then
    select coalesce(v.cancel_notice_weeks, s.default_cancel_notice_weeks) into new.cancel_notice_weeks
      from public.vendors v cross join public.platform_settings s where v.id = new.vendor_id and s.id;
  end if;
  return new;
end;
$$;
revoke execute on function public.orders_apply_notice() from public, anon, authenticated;
create trigger orders_apply_notice before insert on public.orders
  for each row execute function public.orders_apply_notice();

-- The last day of this week (Sunday, Vancouver time), plus `p_extra` weeks.
create function public.week_end(p_extra integer default 0)
returns date
language sql
stable
set search_path = ''
as $$
  select public.vancouver_today() + (7 - extract(isodow from public.vancouver_today())::integer) + 7 * p_extra;
$$;
revoke execute on function public.week_end(integer) from public, anon, authenticated;

-- What cancelling an order now would do: for an accepted plan order with notice, the meals up to the end of the
-- notice stay (kept), and the rest are refunded at the order's price per meal. Otherwise (a new order, catering, or
-- no meal left in the notice) everything not yet on its way is refunded, as before.
create function public.cancel_plan(o public.orders)
returns table (ends_on date, kept integer, refund_cents integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_end date;
  v_kept integer := 0;
  v_gone integer;
begin
  if o.cancel_notice_weeks is not null and o.status in ('active', 'paused') then
    v_end := public.week_end(o.cancel_notice_weeks - 1);
    select count(*)::integer into v_kept from public.deliveries d
     where d.order_id = o.id and d.status in ('scheduled', 'out_for_delivery') and d.deliver_on <= v_end;
  end if;
  if v_kept = 0 then
    return query select null::date, 0, least(public.cancel_refund_cents(o), o.total_cents - o.refunded_cents);
    return;
  end if;
  select count(*)::integer into v_gone from public.deliveries d
   where d.order_id = o.id and d.status in ('delivered', 'failed');
  return query select v_end, v_kept,
    least((greatest(0, o.meals - v_gone - v_kept - o.exit_cancelled_meals)::numeric * o.total_cents / o.meals)::integer,
          o.total_cents - o.refunded_cents);
end;
$$;
revoke execute on function public.cancel_plan(public.orders) from public, anon, authenticated;

create or replace function public.cancel_my_order(p_order uuid)
returns table (refund_cents integer, payment_intent text, refund_id text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  c record;
  v_cut integer;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.customer_id is distinct from (select auth.uid()) then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if (o.status = 'cancelled' and o.cancelled_at is not null) or o.cancel_ends_on is not null then
    return query select o.cancel_refund_cents, o.stripe_payment_intent_id, o.cancel_refund_id;
    return;
  end if;
  if o.status not in ('awaiting_kitchen', 'active', 'paused') then
    raise exception 'This order cannot be cancelled.' using errcode = 'P0001';
  end if;
  if not public.order_cancellable(o) then
    raise exception 'Free cancellation closed % hours before the delivery. Please talk to the kitchen.',
      o.cancel_cutoff_hours using errcode = 'P0001';
  end if;
  select * into c from public.cancel_plan(o);
  if c.ends_on is null then
    update public.orders
    set status = 'cancelled', cancelled_at = now(), updated_at = now(), cancel_refund_cents = c.refund_cents
    where id = p_order
    returning * into o;
    update public.deliveries set status = 'cancelled', updated_at = now()
    where order_id = p_order and status in ('scheduled', 'skipped');
  else
    -- The meals up to the end of the notice stay; later and skipped meals are cancelled and refunded now, and are
    -- no longer owed. The order completes with its last meal.
    update public.deliveries set status = 'cancelled', updated_at = now()
    where order_id = p_order and (status = 'skipped' or (status = 'scheduled' and deliver_on > c.ends_on));
    v_cut := o.meals - o.exit_cancelled_meals - c.kept
             - (select count(*)::integer from public.deliveries d
                where d.order_id = p_order and d.status in ('delivered', 'failed'));
    update public.orders
    set status = 'active', cancel_ends_on = c.ends_on, cancel_refund_cents = c.refund_cents,
        exit_cancelled_meals = exit_cancelled_meals + greatest(0, v_cut), updated_at = now()
    where id = p_order
    returning * into o;
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'order.cancelled', 'orders', p_order::text,
          jsonb_build_object('refund_cents', o.cancel_refund_cents, 'last_meal_on', c.ends_on));
  return query select o.cancel_refund_cents, o.stripe_payment_intent_id, o.cancel_refund_id;
end;
$$;

-- Once cancelled with notice, the meals left are the paid week's: they can't be skipped, paused or moved, and none are
-- added.
create function public.notice_meals_fixed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.orders o where o.id = new.order_id and o.cancel_ends_on is not null) then
    if tg_op = 'INSERT' then
      raise exception 'This plan is cancelled; no meals can be added.' using errcode = 'P0001';
    end if;
    if new.status = 'skipped' and old.status <> 'skipped' then
      raise exception 'You cancelled this plan. Its last meals can''t be skipped or paused.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.notice_meals_fixed() from public, anon, authenticated;
create trigger deliveries_notice_fixed before insert or update of status on public.deliveries
  for each row execute function public.notice_meals_fixed();

-- A kitchen can't close a day with the last meals of a cancelled plan: they were paid for that week.
create function public.closed_date_keeps_notice_meals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  select o.code into v_code
  from public.deliveries d join public.orders o on o.id = d.order_id
  where d.vendor_id = new.vendor_id and d.deliver_on = new.closed_on and o.cancel_ends_on is not null
    and d.status in ('scheduled', 'out_for_delivery')
  limit 1;
  if v_code is not null then
    raise exception 'Order % was cancelled and its last meals, already paid to you, include that day. Deliver them before closing the day.', v_code
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.closed_date_keeps_notice_meals() from public, anon, authenticated;
create trigger vendor_closed_dates_keep_notice before insert on public.vendor_closed_dates
  for each row execute function public.closed_date_keeps_notice_meals();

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
    'subtotal_cents', o.subtotal_cents, 'delivery_fee_cents', o.delivery_fee_cents, 'tax_cents', o.tax_cents, 'tax_rate_bps', o.tax_rate_bps, 'gst_number', o.gst_number,
    'total_cents', o.total_cents, 'refunded_cents', o.refunded_cents, 'paid_at', o.paid_at,
    'created_at', o.created_at,
    'is_gift', o.is_gift, 'gift_from', o.gift_from, 'gift_email', o.gift_email, 'gift_message', o.gift_message,
    'catering_request_id', (select q.request_id from public.catering_quotes q where q.id = o.catering_quote_id),
    'cancel_cutoff_hours', o.cancel_cutoff_hours,
    'kitchen_leaving_on', v.leaving_on, 'exit_refund_cents', o.exit_refund_cents,
    'refund_if_cancelled', case when o.status in ('awaiting_kitchen', 'active', 'paused') and o.cancel_ends_on is null
                                     and public.order_cancellable(o)
                                then c.refund_cents end,
    'last_meal_if_cancelled', case when o.cancel_ends_on is null then c.ends_on end,
    'meals_kept_if_cancelled', case when o.cancel_ends_on is null then c.kept end,
    'cancel_ends_on', o.cancel_ends_on,
    'cancel_refund_cents', o.cancel_refund_cents,
    'refund_pending', (o.status = 'cancelled' or o.cancel_ends_on is not null) and o.cancel_refund_cents > 0
                      and o.cancel_refund_id is null and o.stripe_payment_intent_id is not null,
    'deliveries', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', d.id, 'deliver_on', d.deliver_on,
        'window_start', to_char(d.window_start, 'HH24:MI'), 'window_end', to_char(d.window_end, 'HH24:MI'),
        'status', d.status, 'failure_reason', d.failure_reason,
        'eta_from', d.eta_from, 'eta_to', d.eta_to, 'courier_name', d.courier_name,
        'delivered_at', d.delivered_at,
        'changeable', public.meal_changeable(d) and o.status in ('awaiting_kitchen', 'active')
                      and o.catering_quote_id is null and o.cancel_ends_on is null)
        order by d.deliver_on), '[]')
      from public.deliveries d where d.order_id = o.id)
  )
  from public.orders o
  join public.vendors v on v.id = o.vendor_id
  cross join lateral public.cancel_plan(o) c
  where o.id = p_order and o.customer_id = (select auth.uid()) and o.status <> 'pending_payment';
$$;

-- Paid in advance: a meal stops being held once its week starts (it is due this week, Monday to Sunday, Vancouver
-- time), as well as once it is delivered, or failed with the kitchen's answer. The rest of kitchen_payable() is as it
-- was (new-kitchen reserve, first-payout delay, no payout while a problem is unanswered).
create or replace function public.kitchen_payable(p_vendor uuid)
returns table (
  balance_cents integer, held_cents integer, reserve_cents integer, payable_cents integer,
  first_payout_on date, reserve_until date, open_issues integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t record;
  v_balance integer;
  v_held integer;
  v_reserve integer := 0;
  v_first date;
  v_open integer;
  v_week_end date := public.week_end();
begin
  if not ((select public.owns_vendor(p_vendor)) or (select public.is_admin())
          or (select auth.role()) = 'service_role') then
    raise exception 'Not your kitchen' using errcode = '42501';
  end if;
  select * into t from public.vendor_terms(p_vendor);

  select coalesce(sum(amount_cents), 0)::integer into v_balance
  from public.ledger_entries
  where vendor_id = p_vendor
    and kind in ('charge', 'application_fee', 'refund', 'application_fee_refund', 'transfer_reversal',
                 'adjustment', 'payout');

  select coalesce(sum(case when settled >= meals then 0 else greatest(0, o_net - per_meal * settled) end), 0)::integer
    into v_held
  from (
    select
      (select coalesce(sum(l.amount_cents), 0) from public.ledger_entries l
       where l.order_id = o.id and l.kind in ('charge', 'application_fee', 'refund', 'application_fee_refund',
                                              'transfer_reversal')) as o_net,
      (o.total_cents - o.commission_cents) / o.meals as per_meal,
      o.meals,
      (select count(*) from public.deliveries d where d.order_id = o.id
         and (d.status = 'delivered'
              or (d.status in ('scheduled', 'out_for_delivery') and d.deliver_on <= v_week_end
                  and o.status in ('active', 'paused'))
              or (d.status = 'failed' and exists (select 1 from public.issues i
                                                  where i.delivery_id = d.id and i.status <> 'open')))) as settled
    from public.orders o
    where o.vendor_id = p_vendor and o.paid_at is not null and o.meals > 0
  ) per_order;

  select min(d.deliver_on) + t.first_payout_delay_days into v_first
  from public.deliveries d where d.vendor_id = p_vendor and d.status = 'delivered';

  select count(*)::integer into v_open from public.issues where vendor_id = p_vendor and status = 'open';

  if t.new_kitchen_until is not null and public.vancouver_today() < t.new_kitchen_until then
    v_reserve := greatest(0, (v_balance - v_held)) * t.reserve_bps / 10000;
  end if;

  return query select v_balance, v_held, v_reserve,
    case when v_first is null or public.vancouver_today() < v_first or v_open > 0 then 0
         else greatest(0, v_balance - v_held - v_reserve) end,
    v_first, t.new_kitchen_until, v_open;
end;
$$;
