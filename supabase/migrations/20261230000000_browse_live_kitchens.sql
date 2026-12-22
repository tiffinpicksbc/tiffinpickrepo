-- Phase 2, milestone 3: customers browse live kitchens.
--
-- Customers (signed in or not) read listings only through the two functions below, which return public fields
-- of kitchens that are listed: live (approved, permit checked and unexpired, payouts on; vendor_is_live) and
-- with at least one active plan, one dish, one delivery city and one delivery day. Phone, owner, Stripe and
-- document details are never returned. anon still has no table privileges.

-- ---------------------------------------------------------------------------
-- A stable public address for each kitchen: /kitchens/<slug>. Set once, from the name, on creation.
-- ---------------------------------------------------------------------------
alter table public.vendors
  add column slug text unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 64);

create function public.slugify(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  -- "compare" is a page under /kitchens, so a kitchen cannot have it as its address.
  select case when s = 'compare' then 'compare-kitchen' else s end
  from (select coalesce(
    nullif(trim(both '-' from left(trim(both '-' from regexp_replace(lower(p_text), '[^a-z0-9]+', '-', 'g')), 50)), ''),
    'kitchen'
  ) as s) as t;
$$;

create function public.set_vendor_slug()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base text := public.slugify(new.business_name);
  v_slug text := v_base;
  v_n integer := 1;
begin
  if new.slug is not null then
    return new;
  end if;
  while exists (select 1 from public.vendors where slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;
  new.slug := v_slug;
  return new;
end;
$$;

create trigger vendors_set_slug before insert on public.vendors
  for each row execute function public.set_vendor_slug();

-- Existing kitchens, oldest first.
do $$
declare
  r record;
  v_base text;
  v_slug text;
  v_n integer;
begin
  for r in select id, business_name from public.vendors where slug is null order by created_at loop
    v_base := public.slugify(r.business_name);
    v_slug := v_base;
    v_n := 1;
    while exists (select 1 from public.vendors where slug = v_slug) loop
      v_n := v_n + 1;
      v_slug := v_base || '-' || v_n;
    end loop;
    update public.vendors set slug = v_slug where id = r.id;
  end loop;
end;
$$;

alter table public.vendors alter column slug set not null;

-- ---------------------------------------------------------------------------
-- Listed kitchens.
-- ---------------------------------------------------------------------------
create function public.vendor_is_listed(v public.vendors)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.vendor_is_live(v)
     and exists (select 1 from public.plans p where p.vendor_id = v.id and p.active and p.deleted_at is null)
     and exists (select 1 from public.menu_items m where m.vendor_id = v.id and m.deleted_at is null)
     and exists (select 1 from public.vendor_zones z where z.vendor_id = v.id)
     and exists (select 1 from public.vendor_delivery_days d where d.vendor_id = v.id);
$$;

-- One row per listed kitchen, with what browse, filters and compare need.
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
  where public.vendor_is_listed(v)
  order by v.business_name;
$$;

-- Everything the public kitchen page shows, or null when the kitchen is not listed.
create function public.live_kitchen(p_slug text)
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

revoke execute on function public.vendor_is_listed(public.vendors) from public;
revoke execute on function public.live_kitchens() from public;
revoke execute on function public.live_kitchen(text) from public;
revoke execute on function public.set_vendor_slug() from public;
grant execute on function public.slugify(text) to authenticated, service_role;
grant execute on function public.vendor_is_listed(public.vendors) to authenticated, service_role;
grant execute on function public.live_kitchens() to anon, authenticated, service_role;
grant execute on function public.live_kitchen(text) to anon, authenticated, service_role;
