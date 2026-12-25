-- GST on catering quotes before acceptance (founder, 2026-12-24: "a GST note on catering quotes"). A kitchen that
-- charges GST has it added when the quote becomes an order (orders_apply_gst); the customer now sees it on the quote:
-- `gst_cents` and `gst_rate_bps` at the kitchen's current setting, and `total_cents` includes it, so the total shown
-- is what checkout charges (credits never apply to catering). Same function, same grants.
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
        'gst_rate_bps', g.rate, 'gst_cents', g.cents,
        'total_cents', q.food_cents + q.delivery_fee_cents + g.cents, 'menu', q.menu, 'valid_until', q.valid_until, 'cancel_hours', q.cancel_hours,
        'status', case when q.status = 'sent' and q.valid_until < (now() at time zone 'America/Vancouver')::date
                       then 'expired' else q.status end,
        'acceptable', q.status = 'sent' and public.catering_bookable(r)
                      and q.valid_until >= (now() at time zone 'America/Vancouver')::date
                      and public.vendor_is_listed(v))
        order by q.food_cents + q.delivery_fee_cents + g.cents), '[]')
      from public.catering_quotes q join public.vendors v on v.id = q.vendor_id
      cross join lateral (
        select case when v.charges_gst and v.gst_number is not null then s.gst_rate_bps end as rate,
               case when v.charges_gst and v.gst_number is not null
                    then round((q.food_cents + q.delivery_fee_cents)::numeric * s.gst_rate_bps / 10000)::integer
                    else 0 end as cents
        from public.platform_settings s limit 1
      ) g
      where q.request_id = r.id and q.status <> 'withdrawn')
  )
  from public.catering_requests r
  where r.id = p_request and r.customer_id = (select auth.uid());
$$;
