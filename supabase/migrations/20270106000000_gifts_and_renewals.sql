-- Milestone 4: gift plans and renewal reminders, and checkout respects the city switches.
--
-- Gifts: the buyer pays and gives the recipient's name, phone and address as the delivery details, signs it
-- with their name and can add the recipient's email (told once the order is paid) and a short message. The
-- order stays the buyer's: they see it in My orders and make every change.
--
-- Renewals: when an active plan's last scheduled meal is at most 3 days away, the customer gets one email
-- inviting them to order again (scheduled job `renewal-reminders`).

alter table public.orders
  add column is_gift boolean not null default false,
  add column gift_from text check (char_length(gift_from) between 1 and 80),
  add column gift_email text check (gift_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(gift_email) <= 254),
  add column gift_message text check (char_length(gift_message) <= 300),
  add column gift_notified_at timestamptz,
  add column renewal_reminded_at timestamptz,
  add check (is_gift = (gift_from is not null)),
  add check (is_gift or (gift_email is null and gift_message is null));
grant update (gift_notified_at, renewal_reminded_at) on public.orders to service_role;

-- place_order gains the gift details and refuses cities where ordering is not open yet
-- (city_orders_open(), from the city switches).
drop function public.place_order(uuid, text, text, text, text, text, date);

create function public.place_order(
  p_plan uuid,
  p_customer_name text,
  p_phone text,
  p_city text,
  p_address text,
  p_notes text,
  p_starts_on date,
  p_gift_from text default null,
  p_gift_email text default null,
  p_gift_message text default null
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
  if not public.city_orders_open(p_city) then
    raise exception 'Ordering has not opened in that city yet.' using errcode = 'P0001';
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
    subtotal_cents, delivery_fee_cents, total_cents, commission_bps, commission_cents,
    is_gift, gift_from, gift_email, gift_message)
  values (v_uid, v_vendor.id, v_plan.id, v_plan.name, v_plan.kind, v_plan.what_is_in_a_meal, v_plan.meals,
    trim(p_customer_name), p_phone, p_city, trim(p_address), nullif(trim(p_notes), ''), p_starts_on,
    v_plan.price_cents, v_fee, v_plan.price_cents + v_fee, v_bps,
    -- Commission on the food only, rounded to the nearest cent.
    round(v_plan.price_cents::numeric * v_bps / 10000)::integer,
    nullif(trim(p_gift_from), '') is not null, nullif(trim(p_gift_from), ''),
    nullif(lower(trim(p_gift_email)), ''), nullif(trim(p_gift_message), ''))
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
revoke execute on function public.place_order(uuid, text, text, text, text, text, date, text, text, text) from public, anon;
grant execute on function public.place_order(uuid, text, text, text, text, text, date, text, text, text) to authenticated;


-- Orders whose plan is about to run out and whose customer has not been reminded. Service role only (it reads
-- auth.users for the email address). The plan link is offered only if the plan can still be ordered.
create function public.renewal_reminders_due()
returns table (
  order_id uuid, customer_email text, kitchen_name text, kitchen_slug text, plan_id uuid, plan_name text,
  last_meal date, can_reorder boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, u.email::text, v.business_name, v.slug, o.plan_id, o.plan_name, last.d,
         public.vendor_is_listed(v) and exists (select 1 from public.plans p
                                               where p.id = o.plan_id and p.active and p.deleted_at is null)
  from public.orders o
  join public.vendors v on v.id = o.vendor_id
  join auth.users u on u.id = o.customer_id
  cross join lateral (select max(d.deliver_on) as d from public.deliveries d
                      where d.order_id = o.id and d.status in ('scheduled', 'out_for_delivery', 'delivered')) last
  where o.status = 'active' and o.plan_id is not null and o.renewal_reminded_at is null
    and last.d between public.vancouver_today() and public.vancouver_today() + 3
  order by o.id;
$$;
revoke execute on function public.renewal_reminders_due() from public, anon, authenticated;
grant execute on function public.renewal_reminders_due() to service_role;

-- My orders shows the gift details to the buyer.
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
