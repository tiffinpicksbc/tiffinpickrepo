-- SAMPLE DATA FOR LOCAL DEVELOPMENT ONLY.
-- Loaded by `supabase start` / `supabase db reset` on your machine. It is never
-- pushed to the hosted project (`supabase db push` does not run seed files).
-- All emails use the reserved .invalid domain; every vendor name starts with "SAMPLE".

insert into public.waitlist_students (email, city, campus, diets)
values
  ('sample-student-1@example.invalid', 'surrey', 'kpu_surrey', '{veg}'),
  ('sample-student-2@example.invalid', 'surrey', 'sfu_surrey', '{veg,non_veg}'),
  ('sample-student-3@example.invalid', 'surrey', null, '{jain}'),
  ('sample-student-4@example.invalid', 'ubc_uel', 'ubc_vancouver', '{halal}'),
  ('sample-student-5@example.invalid', 'vancouver', 'langara', '{}'),
  ('sample-student-6@example.invalid', 'burnaby', 'bcit_burnaby', '{veg}'),
  ('sample-student-7@example.invalid', 'abbotsford', null, '{veg}');

insert into public.waitlist_vendors
  (business_name, contact_name, email, phone, city, delivery_areas, permit_status)
values
  ('SAMPLE Surrey Home Kitchen', 'Sample Contact', 'sample-vendor-1@example.invalid', '+16045550101',
   'surrey', '{surrey,delta,langley_city}', 'yes'),
  ('SAMPLE Vancouver Tiffins', 'Sample Contact', 'sample-vendor-2@example.invalid', '+16045550102',
   'vancouver', '{vancouver,ubc_uel,burnaby}', 'in_progress');

-- SAMPLE kitchens (Phase 2). Owner accounts use the reserved .invalid domain and cannot sign in.
insert into auth.users (id, aud, role, email, instance_id)
values
  ('00000000-0000-4000-8000-00000000a001', 'authenticated', 'authenticated', 'sample-kitchen-1@example.invalid',
   '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-00000000a002', 'authenticated', 'authenticated', 'sample-kitchen-2@example.invalid',
   '00000000-0000-0000-0000-000000000000');

update public.profiles set role = 'vendor'
where id in ('00000000-0000-4000-8000-00000000a001', '00000000-0000-4000-8000-00000000a002');

insert into public.vendors
  (owner_id, business_name, base_city, phone, status, commission_bps, terms_note,
   permit_checked_at, permit_expires_on, agreement_version, agreement_accepted_at, submitted_at, first_approved_at)
values
  ('00000000-0000-4000-8000-00000000a001', 'SAMPLE Surrey Home Kitchen', 'surrey', '+16045550101', 'approved',
   null, null, now(), current_date + 365, 'draft-2026-12-22', now(), now(), now()),
  ('00000000-0000-4000-8000-00000000a002', 'SAMPLE Vancouver Tiffins', 'vancouver', '+16045550102', 'submitted',
   1000, 'SAMPLE: launch offer, 10% for the first three months', null, null, 'draft-2026-12-22', now(), now(), null);

-- SAMPLE menu, plans and delivery settings for the approved sample kitchen (milestone 2).
with k as (select id from public.vendors where business_name = 'SAMPLE Surrey Home Kitchen')
update public.vendors set delivery_fee_cents = 300, min_order_cents = 0, daily_capacity = 40
where id = (select id from k);

insert into public.vendor_zones (vendor_id, city)
select id, city from public.vendors, unnest(array['surrey', 'delta', 'langley_city']) as city
where business_name = 'SAMPLE Surrey Home Kitchen';

insert into public.vendor_delivery_days (vendor_id, weekday, window_start, window_end)
select id, d, '11:30', '13:30' from public.vendors, generate_series(1, 5) as d
where business_name = 'SAMPLE Surrey Home Kitchen';

insert into public.menu_items (vendor_id, name, description, diets, allergens_contains, allergens_may_contain, sort_order)
select v.id, m.name, m.description, m.diets, m.contains, m.may_contain, m.sort_order
from public.vendors v,
  (values
    ('SAMPLE Dal makhani', 'Black lentils slow-cooked with butter and cream.', '{veg}'::text[], '{milk}'::text[],
     '{}'::text[], 1),
    ('SAMPLE Aloo gobi', 'Potato and cauliflower, dry curry.', '{veg,jain}', '{}', '{mustard}', 2),
    ('SAMPLE Chicken curry', 'Home-style, medium spice.', '{non_veg,halal}', '{}', '{milk}', 3),
    ('SAMPLE Roti (4)', 'Whole wheat.', '{veg,jain}', '{wheat}', '{}', 4)
  ) as m(name, description, diets, contains, may_contain, sort_order)
where v.business_name = 'SAMPLE Surrey Home Kitchen';

insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
select v.id, p.kind::public.plan_kind, p.name, p.meal, p.meals, p.price
from public.vendors v,
  (values
    ('trial', 'SAMPLE Try us', 'Dal, sabzi, 4 rotis, rice and salad', 1, 1400),
    ('weekly', 'SAMPLE Weekday lunch', 'Dal, sabzi, 4 rotis, rice and salad', 5, 6500),
    ('monthly', 'SAMPLE Monthly lunch', 'Dal, sabzi, 4 rotis, rice and salad', 20, 24000)
  ) as p(kind, name, meal, meals, price)
where v.business_name = 'SAMPLE Surrey Home Kitchen';

-- Local only: pretend Stripe has turned payouts on for the approved sample kitchen so it is listed, and add a
-- second listed SAMPLE kitchen so browse and compare have something to show.
update public.vendors set payouts_enabled = true, about = 'SAMPLE: Punjabi home food, rotis made fresh every morning.'
where business_name = 'SAMPLE Surrey Home Kitchen';

insert into auth.users (id, aud, role, email, instance_id)
values ('00000000-0000-4000-8000-00000000a003', 'authenticated', 'authenticated', 'sample-kitchen-3@example.invalid',
        '00000000-0000-0000-0000-000000000000');
update public.profiles set role = 'vendor' where id = '00000000-0000-4000-8000-00000000a003';

insert into public.vendors
  (owner_id, business_name, base_city, phone, status, about, permit_checked_at, permit_expires_on,
   agreement_version, agreement_accepted_at, submitted_at, first_approved_at, payouts_enabled,
   delivery_fee_cents, min_order_cents)
values
  ('00000000-0000-4000-8000-00000000a003', 'SAMPLE Burnaby Veg Tiffin', 'burnaby', '+16045550103', 'approved',
   'SAMPLE: pure vegetarian Gujarati thali, Jain on request.', now(), current_date + 365, 'draft-2026-12-22', now(),
   now(), now(), true, 0, 2500);

insert into public.vendor_zones (vendor_id, city)
select id, city from public.vendors, unnest(array['burnaby', 'vancouver', 'new_westminster']) as city
where business_name = 'SAMPLE Burnaby Veg Tiffin';

insert into public.vendor_delivery_days (vendor_id, weekday, window_start, window_end)
select id, d, '12:00', '14:00' from public.vendors, generate_series(1, 6) as d
where business_name = 'SAMPLE Burnaby Veg Tiffin';

insert into public.menu_items (vendor_id, name, description, diets, allergens_contains, allergens_may_contain, sort_order)
select v.id, m.name, null, m.diets, m.contains, m.may_contain, m.sort_order
from public.vendors v,
  (values
    ('SAMPLE Gujarati dal', '{veg,jain}'::text[], '{}'::text[], '{peanuts}'::text[], 1),
    ('SAMPLE Sev tameta', '{veg}', '{}', '{peanuts}', 2),
    ('SAMPLE Rotli (3)', '{veg,jain}', '{wheat}', '{}', 3)
  ) as m(name, diets, contains, may_contain, sort_order)
where v.business_name = 'SAMPLE Burnaby Veg Tiffin';

insert into public.plans (vendor_id, kind, name, what_is_in_a_meal, meals, price_cents)
select v.id, p.kind::public.plan_kind, p.name, p.meal, p.meals, p.price
from public.vendors v,
  (values
    ('trial', 'SAMPLE Trial thali', 'Dal, shaak, 3 rotlis, rice', 1, 1200),
    ('weekly', 'SAMPLE Six-day thali', 'Dal, shaak, 3 rotlis, rice', 6, 6900)
  ) as p(kind, name, meal, meals, price)
where v.business_name = 'SAMPLE Burnaby Veg Tiffin';

-- This week's menu for both listed sample kitchens: every dish on each of the next seven days.
insert into public.vendor_menu_days (vendor_id, served_on, menu_item_id)
select m.vendor_id, (now() at time zone 'America/Vancouver')::date + n, m.id
from public.menu_items m
join public.vendors v on v.id = m.vendor_id and v.business_name in ('SAMPLE Surrey Home Kitchen', 'SAMPLE Burnaby Veg Tiffin')
cross join generate_series(0, 6) as n;

-- SAMPLE orders for local development: a customer with an active weekly plan from the Surrey sample kitchen,
-- meals on its next five delivery days, and one order still waiting for the kitchen.
insert into auth.users (id, aud, role, email, instance_id)
values ('00000000-0000-4000-8000-00000000c001', 'authenticated', 'authenticated', 'sample-customer-1@example.invalid',
        '00000000-0000-0000-0000-000000000000');

with k as (select id from public.vendors where business_name = 'SAMPLE Surrey Home Kitchen'),
p as (select id, name, kind, what_is_in_a_meal, meals, price_cents from public.plans
      where name = 'SAMPLE Weekday lunch')
insert into public.orders (code, customer_id, vendor_id, plan_id, status, plan_name, plan_kind, what_is_in_a_meal,
  meals, customer_name, delivery_phone, delivery_city, delivery_address, delivery_notes, starts_on,
  subtotal_cents, delivery_fee_cents, total_cents, commission_bps, commission_cents, paid_at)
select code, '00000000-0000-4000-8000-00000000c001', k.id, p.id, status::public.order_status, p.name, p.kind,
  p.what_is_in_a_meal, p.meals, 'SAMPLE Customer', '+16045550199', 'surrey', addr, 'SAMPLE: ring the side door',
  (now() at time zone 'America/Vancouver')::date + 1, p.price_cents, 300 * p.meals, p.price_cents + 300 * p.meals, 1500,
  round(p.price_cents * 0.15), now()
from k, p, (values ('TP-SAMPLE1', 'active', 'SAMPLE 123 King George Blvd, Surrey'),
                   ('TP-SAMPLE2', 'awaiting_kitchen', 'SAMPLE 456 Fraser Hwy, Surrey')) as o(code, status, addr);

-- Meals on the next five weekdays the Surrey sample kitchen delivers (Monday to Friday).
insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end)
select o.id, o.vendor_id, d::date, '11:30', '13:30'
from public.orders o,
  lateral (select d from generate_series(o.starts_on, o.starts_on + 13, interval '1 day') d
           where extract(isodow from d) between 1 and 5 order by d limit o.meals) days
where o.code in ('TP-SAMPLE1', 'TP-SAMPLE2');

insert into public.ledger_entries (vendor_id, order_id, kind, amount_cents, stripe_object_id, note)
select vendor_id, id, 'charge', total_cents, 'ch_sample_' || code, 'SAMPLE' from public.orders
where code in ('TP-SAMPLE1', 'TP-SAMPLE2');

-- SAMPLE city switch (local development only): ordering is open in Surrey, so the SAMPLE kitchens show both
-- states, open (Surrey) and "Ordering opens soon" (everywhere else). Every city starts closed in production.
-- Ordering is on everywhere by default (it opens where a listed kitchen delivers); pause all but Surrey locally.
update public.service_cities set orders_open = (city = 'surrey') where true;

-- Meal styles (SAMPLE): both sample kitchens cook traditional Indian meals.
update public.plans set styles = '{indian}' where name like 'SAMPLE %';

-- SAMPLE users above are inserted straight into auth.users; Supabase Auth can't read null token columns
-- ("Database error finding user": null created_at and tokens), so they could never sign in locally. Empty strings, as Auth itself stores.
update auth.users
set confirmation_token = coalesce(confirmation_token, ''), recovery_token = coalesce(recovery_token, ''),
    email_change = coalesce(email_change, ''), email_change_token_new = coalesce(email_change_token_new, ''),
    email_change_token_current = coalesce(email_change_token_current, ''), reauthentication_token = coalesce(reauthentication_token, ''),
    phone_change = coalesce(phone_change, ''), phone_change_token = coalesce(phone_change_token, ''),
    created_at = coalesce(created_at, now()), updated_at = coalesce(updated_at, now()),
    email_confirmed_at = coalesce(email_confirmed_at, now()),
    raw_app_meta_data = coalesce(raw_app_meta_data, '{"provider":"email","providers":["email"]}'),
    raw_user_meta_data = coalesce(raw_user_meta_data, '{}')
where email like 'sample-%@example.invalid';

-- Kitchens not on Tiffin Picks yet (SAMPLE, local development only; production copies Clever Puffin's list daily).
insert into public.outside_kitchens (id, name, town, city, serves, towns, delivers_to, phone, website, delivery_note, plans, checked_on)
values
  ('sample-outside-surrey', 'SAMPLE Guildford Home Tiffin', 'Surrey', 'surrey', '{surrey,delta}', '{delta,guildford,surrey}',
   '{Surrey,Guildford,Delta}', '604-555-0181', 'https://outside-sample-one.example/', 'Free delivery over 10 meals',
   '[{"name":"Trial","per":"day","price_cents":1400,"food":"veg","box":"Dal, sabji, rice, 4 rotis","meals":1,"days":null},
     {"name":"Monthly veg","per":"month","price_cents":22000,"food":"veg","box":null,"meals":24,"days":6}]', '2026-12-31'),
  ('sample-outside-burnaby', 'SAMPLE Metrotown Dabba', 'Burnaby', 'burnaby', '{burnaby,vancouver}', '{burnaby,vancouver}',
   '{Burnaby,Vancouver}', null, 'https://outside-sample-two.example/', null, '[]', '2026-12-31');
