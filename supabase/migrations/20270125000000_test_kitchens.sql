-- Test kitchens (founder, 2026-12-22): so the founder can try every flow on the live site before launch. An admin
-- marks a kitchen as a test kitchen. It works like any kitchen (orders, catering, payouts in Stripe's test mode), but
-- it never appears in browse, compare, city pages or the sitemap: its page is reachable only by its link, is not
-- indexed and says it is a test kitchen. Kitchens can't change the flag.

alter table public.vendors add column is_test boolean not null default false;

create or replace function public.live_kitchens()
returns table (
  slug text,
  business_name text,
  base_city text,
  about text,
  cities text[],
  weekdays smallint[],
  diets text[],
  allergens_contains text[],
  allergens_may_contain text[],
  trial_price_cents integer,
  lowest_per_meal_cents integer,
  delivery_fee_cents integer,
  min_order_cents integer,
  dish_names text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    v.slug,
    v.business_name,
    v.base_city,
    v.about,
    (select array_agg(z.city order by z.city = v.base_city desc, z.city) from public.vendor_zones z
      where z.vendor_id = v.id),
    (select array_agg(d.weekday order by d.weekday) from public.vendor_delivery_days d where d.vendor_id = v.id),
    coalesce((select array_agg(distinct x order by x) from public.menu_items m, unnest(m.diets) x
      where m.vendor_id = v.id and m.deleted_at is null), '{}'),
    coalesce((select array_agg(distinct x order by x) from public.menu_items m, unnest(m.allergens_contains) x
      where m.vendor_id = v.id and m.deleted_at is null), '{}'),
    coalesce((select array_agg(distinct x order by x) from public.menu_items m, unnest(m.allergens_may_contain) x
      where m.vendor_id = v.id and m.deleted_at is null
        and not exists (select 1 from public.menu_items c where c.vendor_id = v.id and c.deleted_at is null
                          and x = any (c.allergens_contains))), '{}'),
    (select min(p.price_cents) from public.plans p
      where p.vendor_id = v.id and p.active and p.deleted_at is null and p.kind = 'trial'),
    (select min(round(p.price_cents::numeric / p.meals))::integer from public.plans p
      where p.vendor_id = v.id and p.active and p.deleted_at is null),
    v.delivery_fee_cents,
    v.min_order_cents,
    (select array_agg(m.name order by m.sort_order, m.created_at) from public.menu_items m
      where m.vendor_id = v.id and m.deleted_at is null)
  from public.vendors v
  where public.vendor_is_listed(v) and not v.is_test
  order by v.business_name;
$$;

create or replace function public.live_kitchen(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with v as (select * from public.vendors where slug = p_slug),
  today as (select (now() at time zone 'America/Vancouver')::date as d)
  select jsonb_build_object(
    'slug', v.slug,
    'business_name', v.business_name,
    'is_test', v.is_test,
    'base_city', v.base_city,
    'about', v.about,
    'permit_checked_on', (v.permit_checked_at at time zone 'America/Vancouver')::date,
    'delivery_fee_cents', v.delivery_fee_cents,
    'min_order_cents', v.min_order_cents,
    'cities', (select coalesce(jsonb_agg(z.city order by z.city = v.base_city desc, z.city), '[]')
               from public.vendor_zones z where z.vendor_id = v.id),
    'days', (select coalesce(jsonb_agg(jsonb_build_object(
               'weekday', d.weekday,
               'start', to_char(d.window_start, 'HH24:MI'),
               'end', to_char(d.window_end, 'HH24:MI')) order by d.weekday), '[]')
             from public.vendor_delivery_days d where d.vendor_id = v.id),
    'closed', (select coalesce(jsonb_agg(jsonb_build_object('date', c.closed_on, 'reason', c.reason)
                 order by c.closed_on), '[]')
               from public.vendor_closed_dates c, today
               where c.vendor_id = v.id and c.closed_on between today.d and today.d + 60),
    'plans', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', p.id, 'kind', p.kind, 'name', p.name, 'what_is_in_a_meal', p.what_is_in_a_meal,
                'meals', p.meals, 'price_cents', p.price_cents)
                order by array_position(array['trial', 'weekly', 'monthly'], p.kind::text), p.price_cents), '[]')
              from public.plans p where p.vendor_id = v.id and p.active and p.deleted_at is null),
    'dishes', (select coalesce(jsonb_agg(jsonb_build_object(
                 'id', m.id, 'name', m.name, 'description', m.description, 'diets', m.diets,
                 'contains', m.allergens_contains, 'may_contain', m.allergens_may_contain)
                 order by m.sort_order, m.created_at), '[]')
               from public.menu_items m where m.vendor_id = v.id and m.deleted_at is null),
    'menu', (select coalesce(jsonb_agg(jsonb_build_object('date', md.served_on, 'dishes', md.dishes)
               order by md.served_on), '[]')
             from (select served_on, jsonb_agg(menu_item_id) as dishes
                   from public.vendor_menu_days md
                   join public.menu_items m on m.id = md.menu_item_id and m.deleted_at is null, today
                   where md.vendor_id = v.id and md.served_on between today.d and today.d + 13
                     -- Only days the kitchen delivers and is open.
                     and exists (select 1 from public.vendor_delivery_days dd
                                 where dd.vendor_id = v.id and dd.weekday = extract(isodow from md.served_on))
                     and not exists (select 1 from public.vendor_closed_dates c
                                     where c.vendor_id = v.id and c.closed_on = md.served_on)
                   group by served_on) md)
  )
  from v
  where public.vendor_is_listed(v);
$$;

create or replace function public.city_coverage()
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
       where z.city = c.city and public.vendor_is_listed(v) and not v.is_test),
    c.orders_open,
    (select count(*)::integer from public.orders o where o.delivery_city = c.city and o.paid_at is not null
       and o.paid_at > now() - interval '30 days')
  from public.service_cities c
  order by 2 desc, 1;
end;
$$;

create function public.set_kitchen_test(p_vendor uuid, p_test boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  update public.vendors set is_test = p_test, updated_at = now() where id = p_vendor;
  if not found then
    raise exception 'Kitchen not found' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'vendor.test_kitchen', 'vendors', p_vendor::text, jsonb_build_object('is_test', p_test));
end;
$$;
revoke execute on function public.set_kitchen_test(uuid, boolean) from public, anon;
grant execute on function public.set_kitchen_test(uuid, boolean) to authenticated;
