-- Testers (founder, 2026-12-22): the founder tries the live site with email aliases of their admin address
-- (name+kitchen@..., name+customer@...). Those accounts, and admins, are testers: browse also lists test kitchens
-- for them (live_test_kitchens()), while everyone else never sees a test kitchen.

-- An admin, or an account whose email is an admin's email with a +tag added.
create function public.is_tester()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users me
    join auth.users a on lower(a.email) = lower(regexp_replace(me.email, '\+[^@]*@', '@'))
    join public.profiles p on p.id = a.id and p.role = 'admin'
    where me.id = (select auth.uid()));
$$;
revoke execute on function public.is_tester() from public, anon;
grant execute on function public.is_tester() to authenticated;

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
  where public.vendor_is_listed(v) and v.is_test and public.is_tester()
  order by v.business_name;
$$;
revoke execute on function public.live_test_kitchens() from public, anon;
grant execute on function public.live_test_kitchens() to authenticated;
