-- Meal styles (founder, 2026-12-24: "I don't want to just stick with Indian theme ... balanced meals, protein-based
-- meals, traditional Indian lunches"). Each plan can carry styles the kitchen picks, and an optional protein estimate
-- per meal. Both are the kitchen's own description (like allergens), never checked by us.

alter table public.plans
  add column styles text[] not null default '{}'
    check (styles <@ array['indian', 'balanced', 'high_protein']::text[]),
  add column protein_grams smallint check (protein_grams between 1 and 300);

grant update (styles, protein_grams) on public.plans to authenticated;

-- Browse gets every style a kitchen's active plans have. The return type changes, so both list functions are made again.
drop function public.live_kitchens();
drop function public.live_test_kitchens();

create function public.live_kitchens()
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
  dish_names text[],
  styles text[]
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
      where m.vendor_id = v.id and m.deleted_at is null),
    coalesce((select array_agg(distinct x order by x) from public.plans p, unnest(p.styles) x
      where p.vendor_id = v.id and p.active and p.deleted_at is null), '{}')
  from public.vendors v
  where public.vendor_is_listed(v) and not v.is_test
  order by v.business_name;
$$;

create function public.live_test_kitchens()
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
  dish_names text[],
  styles text[]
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
      where m.vendor_id = v.id and m.deleted_at is null),
    coalesce((select array_agg(distinct x order by x) from public.plans p, unnest(p.styles) x
      where p.vendor_id = v.id and p.active and p.deleted_at is null), '{}')
  from public.vendors v
  where public.vendor_is_listed(v) and v.is_test and public.is_tester()
  order by v.business_name;
$$;

revoke execute on function public.live_kitchens() from public;
grant execute on function public.live_kitchens() to anon, authenticated, service_role;
revoke execute on function public.live_test_kitchens() from public, anon;
grant execute on function public.live_test_kitchens() to authenticated;

-- Each plan on a kitchen page carries its styles and protein estimate.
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
                'meals', p.meals, 'price_cents', p.price_cents, 'styles', p.styles,
                'protein_grams', p.protein_grams)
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
