-- Milestone 6: basic admin metrics (founder: demand compared with kitchen coverage, and kitchen health: on-time
-- rate, refunds and complaints). Admins only, counts and money totals, no personal data. "On time" = delivered
-- before the end of the meal's delivery window (Vancouver time), from the kitchen's own "Delivered" tap.

-- Totals for orders paid and meals due between two dates (Vancouver days, inclusive).
create function public.admin_metrics(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not (select public.is_admin()) then raise exception 'Admins only' using errcode = '42501'; end if;
  if p_to < p_from or p_to - p_from > 366 then
    raise exception 'Pick a range of up to a year.' using errcode = 'P0001';
  end if;
  with paid as (
    select * from public.orders
    where paid_at is not null
      and (paid_at at time zone 'America/Vancouver')::date between p_from and p_to
  ),
  meals as (
    select d.*, d.delivered_at <= ((d.deliver_on + d.window_end) at time zone 'America/Vancouver') as on_time
    from public.deliveries d
    join public.orders o on o.id = d.order_id and o.paid_at is not null
    where d.deliver_on between p_from and p_to
  )
  select jsonb_build_object(
    'orders', (select count(*) from paid),
    'customers', (select count(distinct customer_id) from paid),
    'sales_cents', (select coalesce(sum(total_cents), 0) from paid),
    'commission_cents', (select coalesce(sum(commission_cents), 0) from paid),
    'refunded_cents', (select coalesce(sum(refunded_cents), 0) from paid),
    'meals_delivered', (select count(*) from meals where status = 'delivered'),
    'meals_failed', (select count(*) from meals where status = 'failed'),
    'meals_on_time', (select count(*) from meals where status = 'delivered' and on_time),
    'issues', (select count(*) from public.issues
               where (created_at at time zone 'America/Vancouver')::date between p_from and p_to),
    'issues_open', (select count(*) from public.issues where status = 'open'),
    'kitchens_listed', (select count(*) from public.vendors v where public.vendor_is_listed(v))
  ) into v_result;
  return v_result;
end;
$$;

-- One row per approved kitchen: orders, meals, on-time rate, kitchen-caused refunds, complaints and ratings over
-- the range.
create function public.kitchen_health(p_from date, p_to date)
returns table (
  vendor_id uuid, business_name text, listed boolean, orders integer, meals_delivered integer,
  meals_failed integer, meals_on_time integer, refunds_cents integer, complaints integer, reviews integer,
  rating numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
  select v.id, v.business_name, public.vendor_is_listed(v),
    (select count(*)::integer from public.orders o where o.vendor_id = v.id and o.paid_at is not null
       and (o.paid_at at time zone 'America/Vancouver')::date between p_from and p_to),
    (select count(*)::integer from public.deliveries d where d.vendor_id = v.id and d.status = 'delivered'
       and d.deliver_on between p_from and p_to),
    (select count(*)::integer from public.deliveries d where d.vendor_id = v.id and d.status = 'failed'
       and d.deliver_on between p_from and p_to),
    (select count(*)::integer from public.deliveries d where d.vendor_id = v.id and d.status = 'delivered'
       and d.deliver_on between p_from and p_to
       and d.delivered_at <= ((d.deliver_on + d.window_end) at time zone 'America/Vancouver')),
    -- Money taken from the kitchen for refunds it caused (refunds that reversed its transfer, and explicit
    -- transfer reversals), net of commission returned.
    (select coalesce(-sum(l.amount_cents), 0)::integer from public.ledger_entries l
       where l.vendor_id = v.id and l.kind in ('refund', 'application_fee_refund', 'transfer_reversal')
       and (l.created_at at time zone 'America/Vancouver')::date between p_from and p_to),
    (select count(*)::integer from public.issues i where i.vendor_id = v.id
       and (i.created_at at time zone 'America/Vancouver')::date between p_from and p_to),
    (select count(*)::integer from public.reviews r where r.vendor_id = v.id and r.hidden_at is null),
    (select round(avg((r.taste + r.portion + r.on_time) / 3.0), 1) from public.reviews r
       where r.vendor_id = v.id and r.hidden_at is null)
  from public.vendors v
  where v.first_approved_at is not null
  order by v.business_name;
end;
$$;

-- Per service city: customers waiting, listed kitchens that deliver there, whether ordering is open, and orders
-- paid in the last 30 days. Shows where demand is ahead of kitchens.
create function public.city_coverage()
returns table (city text, waiting integer, kitchens integer, orders_open boolean, orders_30_days integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
  select c.city,
    (select count(*)::integer from public.waitlist_students w where w.city = c.city and w.deleted_at is null),
    (select count(*)::integer from public.vendor_zones z join public.vendors v on v.id = z.vendor_id
       where z.city = c.city and public.vendor_is_listed(v)),
    c.orders_open,
    (select count(*)::integer from public.orders o where o.delivery_city = c.city and o.paid_at is not null
       and o.paid_at > now() - interval '30 days')
  from public.service_cities c
  order by 2 desc, 1;
end;
$$;

revoke execute on function public.admin_metrics(date, date) from public, anon;
revoke execute on function public.kitchen_health(date, date) from public, anon;
revoke execute on function public.city_coverage() from public, anon;
grant execute on function public.admin_metrics(date, date) to authenticated;
grant execute on function public.kitchen_health(date, date) to authenticated;
grant execute on function public.city_coverage() to authenticated;
