-- Kitchens leaving Tiffin Picks (founder, 2026-12-22). The owner picks a last delivery day (today to 60 days out).
-- At once the kitchen is no longer listed (no new orders, catering requests or quotes), its sent quotes are
-- withdrawn and its waitlist places closed. Every paid order keeps the meals up to the last day; meals after it
-- are cancelled and refunded at the order's price per meal (the server refunds on Stripe with reverse_transfer, so
-- it comes off the kitchen's payouts, like any refund the kitchen causes), and each customer is emailed. No meal
-- can be scheduled past the last day afterwards. Payouts carry on for what the kitchen earned.

alter table public.vendors
  add column leaving_on date,
  add column leaving_requested_at timestamptz,
  add column leaving_reason text check (char_length(leaving_reason) <= 500);

alter table public.orders
  add column exit_cancelled_meals smallint not null default 0 check (exit_cancelled_meals >= 0),
  add column exit_refund_cents integer not null default 0 check (exit_refund_cents >= 0),
  add column exit_refund_id text,
  add column exit_notified_at timestamptz;

-- Meals cancelled because the kitchen left are no longer owed.
create or replace function public.meals_owed(p_order uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select o.meals - o.exit_cancelled_meals
         - (select count(*)::integer from public.deliveries d
            where d.order_id = o.id and d.status in ('scheduled', 'out_for_delivery', 'delivered', 'failed'))
  from public.orders o where o.id = p_order;
$$;

-- Cancelling later refunds only the meals not already refunded when the kitchen left.
create or replace function public.cancel_refund_cents(o public.orders)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when gone = 0 and o.exit_cancelled_meals = 0 then o.total_cents
              else (greatest(0, o.meals - gone - o.exit_cancelled_meals)::numeric * o.total_cents / o.meals)::integer end
  from (select count(*)::integer as gone from public.deliveries d
        where d.order_id = o.id and d.status in ('out_for_delivery', 'delivered', 'failed')) g;
$$;

create or replace function public.vendor_is_listed(v public.vendors)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.vendor_is_live(v)
     and v.leaving_on is null
     and exists (select 1 from public.plans p where p.vendor_id = v.id and p.active and p.deleted_at is null)
     and exists (select 1 from public.menu_items m where m.vendor_id = v.id and m.deleted_at is null)
     and exists (select 1 from public.vendor_zones z where z.vendor_id = v.id)
     and exists (select 1 from public.vendor_delivery_days d where d.vendor_id = v.id);
$$;

-- No meal is scheduled or moved past a leaving kitchen's last day.
create function public.deliveries_before_kitchen_leaves()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_last date;
begin
  select leaving_on into v_last from public.vendors where id = new.vendor_id;
  if v_last is not null and new.status = 'scheduled' and new.deliver_on > v_last then
    raise exception 'This kitchen is leaving Tiffin Picks; its last delivery day is %.', to_char(v_last, 'FMMonth FMDD')
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.deliveries_before_kitchen_leaves() from public, anon, authenticated;
create trigger deliveries_before_kitchen_leaves
  before insert or update of deliver_on, status on public.deliveries
  for each row execute function public.deliveries_before_kitchen_leaves();

-- Owner: leave. Returns the paid orders it changed, with the refund each is owed; the server refunds them on
-- Stripe and emails each customer.
create function public.leave_tiffin_picks(p_last_day date, p_reason text default null)
returns table (order_id uuid, refund_cents integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.vendors;
  o public.orders;
  v_kept integer;
  v_cancelled integer;
  v_refund integer;
begin
  select * into v from public.vendors
  where owner_id = (select auth.uid()) and deleted_at is null for update;
  if not found then
    raise exception 'Kitchen not found' using errcode = 'P0002';
  end if;
  if v.leaving_on is not null then
    raise exception 'Your kitchen is already leaving Tiffin Picks.' using errcode = 'P0001';
  end if;
  if v.status not in ('approved', 'suspended') then
    raise exception 'Only a kitchen that has been approved can leave. Email hello@tiffinpicks.ca to close it.'
      using errcode = 'P0001';
  end if;
  if p_last_day is null or p_last_day < public.vancouver_today() or p_last_day > public.vancouver_today() + 60 then
    raise exception 'Pick a last delivery day between today and 60 days from now.' using errcode = 'P0001';
  end if;

  update public.vendors
  set leaving_on = p_last_day, leaving_requested_at = now(), offers_catering = false,
      leaving_reason = nullif(trim(p_reason), ''), updated_at = now()
  where id = v.id;
  update public.catering_quotes set status = 'withdrawn' where vendor_id = v.id and status = 'sent';
  update public.kitchen_waitlist set left_at = now() where vendor_id = v.id and left_at is null;

  for o in
    select * from public.orders
    where vendor_id = v.id and status in ('awaiting_kitchen', 'active', 'paused') and paid_at is not null
    for update
  loop
    update public.deliveries set status = 'cancelled', updated_at = now()
    where deliveries.order_id = o.id and status in ('scheduled', 'skipped') and deliver_on > p_last_day;
    select count(*)::integer into v_kept from public.deliveries d
    where d.order_id = o.id and d.status in ('scheduled', 'out_for_delivery', 'delivered', 'failed');
    v_cancelled := greatest(0, o.meals - v_kept);
    v_refund := least(
      case when v_kept = 0 then o.total_cents else (v_cancelled::numeric * o.total_cents / o.meals)::integer end,
      o.total_cents - o.refunded_cents);
    update public.orders
    set exit_cancelled_meals = v_cancelled, exit_refund_cents = greatest(0, v_refund), updated_at = now(),
        status = case when v_kept = 0 then 'cancelled'::public.order_status
                      when o.status = 'paused' then 'active'::public.order_status
                      else o.status end,
        cancelled_at = case when v_kept = 0 then now() else cancelled_at end
    where id = o.id;
    perform public.complete_order_if_done(o.id);
    order_id := o.id;
    refund_cents := greatest(0, v_refund);
    return next;
  end loop;

  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'vendor.leaving', 'vendors', v.id::text,
          jsonb_build_object('last_day', p_last_day));
end;
$$;
revoke execute on function public.leave_tiffin_picks(date, text) from public, anon;
grant execute on function public.leave_tiffin_picks(date, text) to authenticated;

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
    'is_gift', o.is_gift, 'gift_from', o.gift_from, 'gift_email', o.gift_email, 'gift_message', o.gift_message,
    'catering_request_id', (select q.request_id from public.catering_quotes q where q.id = o.catering_quote_id),
    'cancel_cutoff_hours', o.cancel_cutoff_hours,
    'kitchen_leaving_on', v.leaving_on, 'exit_refund_cents', o.exit_refund_cents,
    'refund_if_cancelled', case when o.status in ('awaiting_kitchen', 'active', 'paused') and public.order_cancellable(o)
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
        'changeable', public.meal_changeable(d) and o.status in ('awaiting_kitchen', 'active')
                      and o.catering_quote_id is null)
        order by d.deliver_on), '[]')
      from public.deliveries d where d.order_id = o.id)
  )
  from public.orders o
  join public.vendors v on v.id = o.vendor_id
  where o.id = p_order and o.customer_id = (select auth.uid()) and o.status <> 'pending_payment';
$$;
