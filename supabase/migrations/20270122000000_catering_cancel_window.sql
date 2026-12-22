-- Catering cancellation, per kitchen (founder, 2026-12-22): each kitchen sets how long before the delivery a
-- customer can still cancel a catering booking for a full refund; the platform default is 24 hours. The window is
-- copied onto each quote when it is sent and onto the order when the quote is accepted, so a kitchen changing its
-- setting never changes a booking already made. After the window, cancelling is closed: the customer talks to the
-- kitchen. Plan orders keep their own rule (cancel_cutoff_hours null: meals not yet on their way are refunded).

alter table public.platform_settings
  add column default_catering_cancel_hours smallint not null default 24
    check (default_catering_cancel_hours between 12 and 336);

alter table public.vendors
  add column catering_cancel_hours smallint check (catering_cancel_hours between 12 and 336);
grant update (catering_cancel_hours) on public.vendors to authenticated;

alter table public.catering_quotes
  add column cancel_hours smallint not null default 24 check (cancel_hours between 12 and 336);

alter table public.orders
  add column cancel_cutoff_hours smallint check (cancel_cutoff_hours between 12 and 336);
update public.orders set cancel_cutoff_hours = 24 where catering_quote_id is not null;

-- The customer can still cancel: no window (plans), or every open delivery starts more than the window from now.
create function public.order_cancellable(o public.orders)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select o.cancel_cutoff_hours is null
      or not exists (select 1 from public.deliveries d
                     where d.order_id = o.id and d.status in ('scheduled', 'out_for_delivery')
                       and d.deliver_on + d.window_start - make_interval(hours => o.cancel_cutoff_hours)
                           <= (now() at time zone 'America/Vancouver'));
$$;
revoke execute on function public.order_cancellable(public.orders) from public, anon, authenticated;
grant execute on function public.order_cancellable(public.orders) to service_role;

create or replace function public.send_catering_quote(
  p_request uuid,
  p_food_cents integer,
  p_delivery_fee_cents integer,
  p_menu text,
  p_valid_until date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_vendor public.vendors;
  v_request public.catering_requests;
  v_today date := (now() at time zone 'America/Vancouver')::date;
  v_id uuid;
begin
  select * into v_vendor from public.vendors where owner_id = v_uid;
  if not found then
    raise exception 'No kitchen' using errcode = '42501';
  end if;
  select * into v_request from public.catering_requests where id = p_request for update;
  if not found or not public.catering_bookable(v_request) or not public.catering_kitchen_matches(v_vendor, v_request) then
    raise exception 'This request is no longer open to your kitchen.' using errcode = 'P0001';
  end if;
  if p_valid_until is null or p_valid_until < v_today or p_valid_until > v_request.event_on then
    raise exception 'The quote must be valid from today up to the event date.' using errcode = 'P0001';
  end if;
  if p_food_cents is null or p_food_cents < 100 or coalesce(p_delivery_fee_cents, 0) < 0 then
    raise exception 'Enter the price.' using errcode = 'P0001';
  end if;
  if p_food_cents < v_vendor.min_order_cents then
    raise exception 'The price is below your own minimum order.' using errcode = 'P0001';
  end if;
  insert into public.catering_quotes (request_id, vendor_id, food_cents, delivery_fee_cents, menu, valid_until,
    cancel_hours)
  values (p_request, v_vendor.id, p_food_cents, coalesce(p_delivery_fee_cents, 0), trim(p_menu), p_valid_until,
    (select coalesce(v_vendor.catering_cancel_hours, s.default_catering_cancel_hours) from public.platform_settings s))
  on conflict (request_id, vendor_id) do update
    set food_cents = excluded.food_cents, delivery_fee_cents = excluded.delivery_fee_cents, menu = excluded.menu,
        valid_until = excluded.valid_until, cancel_hours = excluded.cancel_hours, status = 'sent',
        version = public.catering_quotes.version + 1
    where public.catering_quotes.status in ('sent', 'withdrawn')
  returning id into v_id;
  if v_id is null then
    raise exception 'This quote can''t be changed any more.' using errcode = 'P0001';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (v_uid, 'catering.quoted', 'catering_quotes', v_id::text,
          jsonb_build_object('request_id', p_request, 'food_cents', p_food_cents));
  return v_id;
end;
$$;

create or replace function public.accept_catering_quote(
  p_quote uuid,
  p_customer_name text,
  p_phone text,
  p_address text,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_quote public.catering_quotes;
  v_request public.catering_requests;
  v_vendor public.vendors;
  v_bps integer;
  v_order uuid;
  v_start time;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select * into v_quote from public.catering_quotes where id = p_quote;
  if not found then
    raise exception 'This quote is no longer available.' using errcode = 'P0001';
  end if;
  select * into v_request from public.catering_requests
  where id = v_quote.request_id and customer_id = v_uid for update;
  if not found then
    raise exception 'This quote is no longer available.' using errcode = 'P0001';
  end if;
  if not public.catering_bookable(v_request) then
    raise exception 'This request can no longer be booked.' using errcode = 'P0001';
  end if;
  if v_quote.status <> 'sent' or v_quote.valid_until < (now() at time zone 'America/Vancouver')::date then
    raise exception 'This quote is no longer available.' using errcode = 'P0001';
  end if;
  select * into v_vendor from public.vendors where id = v_quote.vendor_id for update;
  if not public.vendor_is_listed(v_vendor) then
    raise exception 'This kitchen is not taking orders right now.' using errcode = 'P0001';
  end if;
  if not public.city_orders_open(v_request.city) then
    raise exception 'Ordering isn''t open in that city right now.' using errcode = 'P0001';
  end if;

  -- One checkout at a time per request.
  perform public.cancel_unpaid_order(o.id)
  from public.orders o join public.catering_quotes q on q.id = o.catering_quote_id
  where q.request_id = v_request.id and o.status = 'pending_payment';

  select coalesce(v_vendor.commission_bps, s.default_commission_bps) into v_bps from public.platform_settings s;
  insert into public.orders (customer_id, vendor_id, catering_quote_id, plan_name, what_is_in_a_meal, meals,
    customer_name, delivery_phone, delivery_city, delivery_address, delivery_notes, starts_on,
    subtotal_cents, delivery_fee_cents, total_cents, commission_bps, commission_cents,
    cancel_cutoff_hours)
  values (v_uid, v_vendor.id, v_quote.id, 'Catering for ' || v_request.guests || ' guests', left(v_quote.menu, 300), 1,
    trim(p_customer_name), p_phone, v_request.city, trim(p_address), nullif(trim(p_notes), ''), v_request.event_on,
    v_quote.food_cents, v_quote.delivery_fee_cents, v_quote.food_cents + v_quote.delivery_fee_cents, v_bps,
    round(v_quote.food_cents::numeric * v_bps / 10000)::integer, v_quote.cancel_hours)
  returning id into v_order;

  -- One delivery: the hour before the food should arrive.
  v_start := case when v_request.deliver_at < time '01:00' then time '00:00'
                  else v_request.deliver_at - interval '1 hour' end;
  insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end)
  values (v_order, v_vendor.id, v_request.event_on, v_start, v_request.deliver_at);

  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (v_uid, 'order.placed', 'orders', v_order::text,
          jsonb_build_object('vendor_id', v_vendor.id, 'catering_quote_id', v_quote.id));
  return v_order;
end;
$$;

create or replace function public.my_catering_request(p_request uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'code', r.code, 'city', r.city, 'event_on', r.event_on,
    'deliver_at', to_char(r.deliver_at, 'HH24:MI'), 'guests', r.guests, 'diets', r.diets,
    'budget_cents', r.budget_cents, 'details', r.details, 'status', r.status,
    'bookable', public.catering_bookable(r), 'booked_order_id', r.booked_order_id, 'created_at', r.created_at,
    'quotes', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', q.id, 'kitchen_name', v.business_name, 'kitchen_slug', v.slug,
        'food_cents', q.food_cents, 'delivery_fee_cents', q.delivery_fee_cents,
        'total_cents', q.food_cents + q.delivery_fee_cents, 'menu', q.menu, 'valid_until', q.valid_until, 'cancel_hours', q.cancel_hours,
        'status', case when q.status = 'sent' and q.valid_until < (now() at time zone 'America/Vancouver')::date
                       then 'expired' else q.status end,
        'acceptable', q.status = 'sent' and public.catering_bookable(r)
                      and q.valid_until >= (now() at time zone 'America/Vancouver')::date
                      and public.vendor_is_listed(v))
        order by q.food_cents + q.delivery_fee_cents), '[]')
      from public.catering_quotes q join public.vendors v on v.id = q.vendor_id
      where q.request_id = r.id and q.status <> 'withdrawn')
  )
  from public.catering_requests r
  where r.id = p_request and r.customer_id = (select auth.uid());
$$;

create or replace function public.cancel_my_order(p_order uuid)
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
  if not public.order_cancellable(o) then
    raise exception 'Free cancellation closed % hours before the delivery. Please talk to the kitchen.',
      o.cancel_cutoff_hours using errcode = 'P0001';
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
