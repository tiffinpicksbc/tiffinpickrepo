-- Open sign-up (founder, 2026-12-24: "I'm not liking this waitlist idea ... just sign up. And then as the kitchens
-- join, they will see it").
--
-- 1. Ordering opens by itself in a city once a listed kitchen delivers there. orders_open is now the admin's stop
--    switch: on for every city unless an admin pauses it on /admin/cities.
-- 2. The welcome credit goes to every new customer (no paid order yet), not only waitlist members.
-- 3. Referrals count only for a new account: one made in the last day with no paid order.

-- opened_at now just records when the switch was last turned on, so it no longer has to match orders_open.
alter table public.service_cities drop constraint service_cities_check;
alter table public.service_cities alter column orders_open set default true;
update public.service_cities set orders_open = true, opened_at = coalesce(opened_at, now()) where not orders_open;

-- A city is open for orders when it isn't paused and a listed kitchen (test kitchens included, so testing works)
-- delivers there.
create or replace function public.open_cities()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select c.city from public.service_cities c
   where c.orders_open
     and exists (select 1 from public.vendor_zones z join public.vendors v on v.id = z.vendor_id
                  where z.city = c.city and public.vendor_is_listed(v))
   order by c.city;
$$;

create or replace function public.city_orders_open(p_city text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.open_cities() c where c = p_city);
$$;

create or replace function public.grant_launch_credit(p_customer uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.platform_settings;
begin
  select * into s from public.platform_settings where id;
  if s.launch_credit_cents < 100 then
    return;
  end if;
  if exists (select 1 from public.customer_credits where customer_id = p_customer and kind = 'launch')
     or exists (select 1 from public.orders where customer_id = p_customer and paid_at is not null) then
    return;
  end if;
  insert into public.customer_credits (customer_id, kind, amount_cents, min_order_cents, expires_at)
  values (p_customer, 'launch', s.launch_credit_cents, s.credit_min_order_cents,
          now() + make_interval(days => s.credit_days))
  on conflict do nothing;
end;
$$;

create or replace function public.record_referral(p_code text, p_email text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_referrer uuid;
  v_id uuid;
begin
  select c.customer_id into v_referrer
    from public.referral_codes c join auth.users u on u.id = c.customer_id
   where c.code = upper(btrim(p_code)) and lower(u.email) <> lower(btrim(p_email));
  if v_referrer is null then
    return false;
  end if;
  -- Only new customers count: no account older than a day, no paid order.
  if exists (select 1 from auth.users u where lower(u.email) = lower(btrim(p_email))
               and (u.created_at < now() - interval '1 day'
                    or exists (select 1 from public.orders o where o.customer_id = u.id and o.paid_at is not null))) then
    return false;
  end if;
  insert into public.referrals (referrer_id, referred_email)
  values (v_referrer, lower(btrim(p_email)))
  on conflict (referred_email) do nothing
  returning id into v_id;
  return v_id is not null;
end;
$$;
