-- Milestone 4: customers see their own orders in My orders, with the kitchen's name, public address and phone
-- (the phone is shown with dispatch details, a founder decision). Customers cannot read vendors directly.

create function public.my_orders()
returns table (
  id uuid,
  code text,
  status public.order_status,
  kitchen_name text,
  kitchen_slug text,
  plan_name text,
  meals smallint,
  starts_on date,
  total_cents integer,
  refunded_cents integer,
  created_at timestamptz,
  next_delivery date,
  meals_left bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.code, o.status, v.business_name, v.slug, o.plan_name, o.meals, o.starts_on, o.total_cents,
         o.refunded_cents, o.created_at,
         (select min(d.deliver_on) from public.deliveries d
           where d.order_id = o.id and d.status in ('scheduled', 'out_for_delivery')),
         (select count(*) from public.deliveries d
           where d.order_id = o.id and d.status in ('scheduled', 'out_for_delivery'))
  from public.orders o
  join public.vendors v on v.id = o.vendor_id
  where o.customer_id = (select auth.uid())
    -- Checkouts that were never paid are not orders yet.
    and not (o.status = 'cancelled' and o.paid_at is null)
    and o.status <> 'pending_payment'
  order by o.created_at desc;
$$;

create function public.my_order(p_order uuid)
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
    'deliveries', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', d.id, 'deliver_on', d.deliver_on,
        'window_start', to_char(d.window_start, 'HH24:MI'), 'window_end', to_char(d.window_end, 'HH24:MI'),
        'status', d.status, 'failure_reason', d.failure_reason,
        'eta_from', d.eta_from, 'eta_to', d.eta_to, 'courier_name', d.courier_name,
        'delivered_at', d.delivered_at) order by d.deliver_on), '[]')
      from public.deliveries d where d.order_id = o.id)
  )
  from public.orders o
  join public.vendors v on v.id = o.vendor_id
  where o.id = p_order and o.customer_id = (select auth.uid()) and o.status <> 'pending_payment';
$$;

revoke execute on function public.my_orders() from public, anon;
revoke execute on function public.my_order(uuid) from public, anon;
grant execute on function public.my_orders() to authenticated;
grant execute on function public.my_order(uuid) to authenticated;
