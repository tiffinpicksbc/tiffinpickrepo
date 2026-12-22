-- Milestone 7: catering. A signed-in customer sends an event request (city, date, time, guests, diets, budget,
-- details). Listed kitchens that offer catering, deliver to that city and are open that day see it and send a
-- quote (food price, delivery fee, menu). The customer accepts one quote and pays in full through the same Stripe
-- checkout as plans (founder decision); the order then follows the usual path: the kitchen confirms or declines
-- (full refund), delivers once, and payouts, problems, reviews and chargebacks work as for any order.
--
-- Kitchens never see who asked until an order is paid: they read requests through kitchen_catering_requests(),
-- which leaves out the customer. Nobody writes these tables directly.

-- Kitchens switch catering on for themselves.
alter table public.vendors add column offers_catering boolean not null default false;
grant update (offers_catering) on public.vendors to authenticated;

-- How many days ahead an event must be when it is requested (kitchens need time to plan and buy).
alter table public.platform_settings
  add column catering_min_days_ahead smallint not null default 3 check (catering_min_days_ahead between 1 and 30);

create table public.catering_requests (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('CR-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))),
  customer_id uuid not null references auth.users (id) on delete restrict,
  city text not null check (public.is_service_city(city)),
  event_on date not null,
  deliver_at time not null, -- when the food should arrive (Vancouver time)
  guests smallint not null check (guests between 10 and 1000),
  diets text[] not null default '{}' check (cardinality(diets) <= 4),
  budget_cents integer check (budget_cents between 100 and 10000000),
  details text check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'booked', 'closed')),
  booked_order_id uuid references public.orders (id) on delete restrict,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'booked') = (booked_order_id is not null))
);
create index catering_requests_customer_idx on public.catering_requests (customer_id, created_at desc);
create index catering_requests_open_idx on public.catering_requests (city, event_on) where status = 'open';
create index catering_requests_booked_order_idx on public.catering_requests (booked_order_id)
  where booked_order_id is not null;

create table public.catering_quotes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.catering_requests (id) on delete restrict,
  vendor_id uuid not null references public.vendors (id) on delete restrict,
  food_cents integer not null check (food_cents between 100 and 10000000),
  delivery_fee_cents integer not null default 0 check (delivery_fee_cents between 0 and 100000),
  currency text not null default 'CAD' check (currency = 'CAD'),
  menu text not null check (char_length(menu) between 10 and 1000), -- what the kitchen will bring
  valid_until date not null,
  status text not null default 'sent' check (status in ('sent', 'withdrawn', 'accepted', 'declined')),
  version smallint not null default 1, -- bumped on each change, so each version is emailed once
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, vendor_id)
);
create index catering_quotes_vendor_idx on public.catering_quotes (vendor_id, created_at desc);

alter table public.orders
  add constraint orders_catering_quote_fk foreign key (catering_quote_id) references public.catering_quotes (id);
create index orders_catering_quote_idx on public.orders (catering_quote_id) where catering_quote_id is not null;

create trigger catering_requests_touch before update on public.catering_requests
  for each row execute function public.touch_updated_at();
create trigger catering_quotes_touch before update on public.catering_quotes
  for each row execute function public.touch_updated_at();

alter table public.catering_requests enable row level security;
alter table public.catering_quotes enable row level security;
grant select on public.catering_requests, public.catering_quotes to authenticated;
grant select on public.catering_requests, public.catering_quotes to service_role;

create policy "Customers read their catering requests" on public.catering_requests for select to authenticated
  using (customer_id = (select auth.uid()));
create policy "Admins read catering requests" on public.catering_requests for select to authenticated
  using ((select public.is_admin()));
create policy "Customers read quotes on their requests" on public.catering_quotes for select to authenticated
  using (status <> 'withdrawn' and exists (select 1 from public.catering_requests r
                                           where r.id = request_id and r.customer_id = (select auth.uid())));
create policy "Kitchens read their quotes" on public.catering_quotes for select to authenticated
  using ((select public.owns_vendor(vendor_id)));
create policy "Admins read catering quotes" on public.catering_quotes for select to authenticated
  using ((select public.is_admin()));

-- A kitchen can take a request: listed, offers catering, delivers to the city, not closed that day.
create function public.catering_kitchen_matches(p_vendor public.vendors, p_request public.catering_requests)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_vendor.offers_catering
     and public.vendor_is_listed(p_vendor)
     and p_vendor.owner_id <> p_request.customer_id
     and exists (select 1 from public.vendor_zones z where z.vendor_id = p_vendor.id and z.city = p_request.city)
     and not exists (select 1 from public.vendor_closed_dates c
                     where c.vendor_id = p_vendor.id and c.closed_on = p_request.event_on);
$$;
revoke execute on function public.catering_kitchen_matches(public.vendors, public.catering_requests)
  from public, anon, authenticated;
grant execute on function public.catering_kitchen_matches(public.vendors, public.catering_requests) to service_role;

-- The customer can still book: the food arrives later than change_cutoff_hours from now (Vancouver time).
create function public.catering_bookable(p_request public.catering_requests)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_request.status = 'open'
     and p_request.event_on + p_request.deliver_at - make_interval(hours => s.change_cutoff_hours)
         > (now() at time zone 'America/Vancouver')
  from public.platform_settings s;
$$;
revoke execute on function public.catering_bookable(public.catering_requests) from public, anon, authenticated;
grant execute on function public.catering_bookable(public.catering_requests) to service_role;

-- A signed-in customer asks for catering. Returns the request id. Errors (P0001) are written for customers.
create function public.create_catering_request(
  p_city text,
  p_event_on date,
  p_deliver_at time,
  p_guests integer,
  p_diets text[],
  p_details text,
  p_budget_cents integer default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'America/Vancouver')::date;
  v_min smallint;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select catering_min_days_ahead into v_min from public.platform_settings;
  if not public.city_orders_open(p_city) then
    raise exception 'Ordering isn''t open in that city yet.' using errcode = 'P0001';
  end if;
  if p_event_on is null or p_event_on < v_today + v_min or p_event_on > v_today + 180 then
    raise exception 'Pick an event date at least % days from today and within 6 months.', v_min
      using errcode = 'P0001';
  end if;
  if p_guests is null or p_guests not between 10 and 1000 then
    raise exception 'Catering is for 10 to 1000 guests.' using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(coalesce(p_diets, '{}')) d where not public.is_dish_diet(d)) then
    raise exception 'Unknown diet.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.catering_requests
      where customer_id = v_uid and status = 'open' and event_on >= v_today) >= 3 then
    raise exception 'You have 3 open requests. Book or close one before asking again.' using errcode = 'P0001';
  end if;
  insert into public.catering_requests (customer_id, city, event_on, deliver_at, guests, diets, budget_cents, details)
  values (v_uid, p_city, p_event_on, p_deliver_at, p_guests,
          (select coalesce(array_agg(distinct d order by d), '{}') from unnest(coalesce(p_diets, '{}')) d),
          p_budget_cents, nullif(trim(p_details), ''))
  returning id into v_id;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (v_uid, 'catering.requested', 'catering_requests', v_id::text, jsonb_build_object('city', p_city));
  return v_id;
end;
$$;
revoke execute on function public.create_catering_request(text, date, time, integer, text[], text, integer)
  from public, anon;
grant execute on function public.create_catering_request(text, date, time, integer, text[], text, integer)
  to authenticated;

-- Server (service role): the kitchens to tell about a new request, with their owner, for emails.
create function public.catering_request_kitchens(p_request uuid)
returns table (vendor_id uuid, owner_id uuid, business_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select v.id, v.owner_id, v.business_name
  from public.catering_requests r
  join public.vendors v on public.catering_kitchen_matches(v, r)
  where r.id = p_request and r.status = 'open';
$$;
revoke execute on function public.catering_request_kitchens(uuid) from public, anon, authenticated;
grant execute on function public.catering_request_kitchens(uuid) to service_role;

-- The customer closes an open request (no longer needed). Quotes stay for the record.
create function public.close_my_catering_request(p_request uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.catering_requests set status = 'closed', closed_at = now()
  where id = p_request and customer_id = (select auth.uid()) and status = 'open';
  if not found then
    raise exception 'This request is not open.' using errcode = 'P0001';
  end if;
  update public.catering_quotes set status = 'declined' where request_id = p_request and status = 'sent';
end;
$$;
revoke execute on function public.close_my_catering_request(uuid) from public, anon;
grant execute on function public.close_my_catering_request(uuid) to authenticated;

-- The kitchen owner's view: open requests it can quote on, and every request it has quoted on. No customer
-- details: those come with a paid order.
create function public.kitchen_catering_requests()
returns table (
  request_id uuid, code text, city text, event_on date, deliver_at text, guests smallint, diets text[],
  budget_cents integer, details text, request_status text, can_quote boolean,
  quote_id uuid, food_cents integer, delivery_fee_cents integer, menu text, valid_until date, quote_status text,
  order_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.code, r.city, r.event_on, to_char(r.deliver_at, 'HH24:MI'), r.guests, r.diets, r.budget_cents,
         r.details,
         case when r.status = 'booked' and r.booked_order_id = o.id then 'booked_by_you'
              when r.status = 'booked' then 'booked'
              when r.status = 'open' and not public.catering_bookable(r) then 'past'
              else r.status end,
         public.catering_bookable(r) and public.catering_kitchen_matches(v, r)
           and coalesce(q.status, 'sent') in ('sent', 'withdrawn'),
         q.id, q.food_cents, q.delivery_fee_cents, q.menu, q.valid_until, q.status, o.id
  from public.vendors v
  join public.catering_requests r on true
  left join public.catering_quotes q on q.request_id = r.id and q.vendor_id = v.id
  left join public.orders o on o.catering_quote_id = q.id and o.paid_at is not null
  where v.owner_id = (select auth.uid())
    and (q.id is not null or (public.catering_bookable(r) and public.catering_kitchen_matches(v, r)))
  order by r.event_on, r.created_at;
$$;
revoke execute on function public.kitchen_catering_requests() from public, anon;
grant execute on function public.kitchen_catering_requests() to authenticated;

-- The kitchen sends (or changes, or sends again after withdrawing) its quote. Returns the quote id. Accepted and
-- declined quotes are final.
create function public.send_catering_quote(
  p_request uuid,
  p_food_cents integer,
  p_delivery_fee_cents integer,
  p_menu text,
  p_valid_until date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_vendor public.vendors;
  v_request public.catering_requests;
  v_today date := (now() at time zone 'America/Vancouver')::date;
  v_id uuid;
begin
  select * into v_vendor from public.vendors where owner_id = v_uid;
  if not found then
    raise exception 'No kitchen' using errcode = '42501';
  end if;
  select * into v_request from public.catering_requests where id = p_request for update;
  if not found or not public.catering_bookable(v_request) or not public.catering_kitchen_matches(v_vendor, v_request) then
    raise exception 'This request is no longer open to your kitchen.' using errcode = 'P0001';
  end if;
  if p_valid_until is null or p_valid_until < v_today or p_valid_until > v_request.event_on then
    raise exception 'The quote must be valid from today up to the event date.' using errcode = 'P0001';
  end if;
  if p_food_cents is null or p_food_cents < 100 or coalesce(p_delivery_fee_cents, 0) < 0 then
    raise exception 'Enter the price.' using errcode = 'P0001';
  end if;
  if p_food_cents < v_vendor.min_order_cents then
    raise exception 'The price is below your own minimum order.' using errcode = 'P0001';
  end if;
  insert into public.catering_quotes (request_id, vendor_id, food_cents, delivery_fee_cents, menu, valid_until)
  values (p_request, v_vendor.id, p_food_cents, coalesce(p_delivery_fee_cents, 0), trim(p_menu), p_valid_until)
  on conflict (request_id, vendor_id) do update
    set food_cents = excluded.food_cents, delivery_fee_cents = excluded.delivery_fee_cents, menu = excluded.menu,
        valid_until = excluded.valid_until, status = 'sent', version = public.catering_quotes.version + 1
    where public.catering_quotes.status in ('sent', 'withdrawn')
  returning id into v_id;
  if v_id is null then
    raise exception 'This quote can''t be changed any more.' using errcode = 'P0001';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (v_uid, 'catering.quoted', 'catering_quotes', v_id::text,
          jsonb_build_object('request_id', p_request, 'food_cents', p_food_cents));
  return v_id;
end;
$$;
revoke execute on function public.send_catering_quote(uuid, integer, integer, text, date) from public, anon;
grant execute on function public.send_catering_quote(uuid, integer, integer, text, date) to authenticated;

create function public.withdraw_catering_quote(p_quote uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.catering_quotes set status = 'withdrawn'
  where id = p_quote and status = 'sent' and public.owns_vendor(vendor_id)
    and not exists (select 1 from public.orders o where o.catering_quote_id = p_quote and o.status = 'pending_payment');
  if not found then
    raise exception 'This quote can''t be withdrawn now.' using errcode = 'P0001';
  end if;
end;
$$;
revoke execute on function public.withdraw_catering_quote(uuid) from public, anon;
grant execute on function public.withdraw_catering_quote(uuid) to authenticated;

-- The customer's view of one request with its quotes (kitchen name, page and rating; withdrawn quotes left out).
create function public.my_catering_request(p_request uuid)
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
        'total_cents', q.food_cents + q.delivery_fee_cents, 'menu', q.menu, 'valid_until', q.valid_until,
        'status', case when q.status = 'sent' and q.valid_until < (now() at time zone 'America/Vancouver')::date
                       then 'expired' else q.status end,
        'acceptable', q.status = 'sent' and public.catering_bookable(r)
                      and q.valid_until >= (now() at time zone 'America/Vancouver')::date
                      and public.vendor_is_listed(v))
        order by q.food_cents + q.delivery_fee_cents), '[]')
      from public.catering_quotes q join public.vendors v on v.id = q.vendor_id
      where q.request_id = r.id and q.status <> 'withdrawn')
  )
  from public.catering_requests r
  where r.id = p_request and r.customer_id = (select auth.uid());
$$;
revoke execute on function public.my_catering_request(uuid) from public, anon;
grant execute on function public.my_catering_request(uuid) to authenticated;

-- The customer accepts a quote: an unpaid order for the event, held while they pay on Stripe Checkout (the same
-- checkout as plans). Commission on the food only, at the kitchen's rate in force. Returns the order id. Earlier
-- unpaid checkouts for the same request are cancelled here; the server expires their Stripe sessions first.
create function public.accept_catering_quote(
  p_quote uuid,
  p_customer_name text,
  p_phone text,
  p_address text,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_quote public.catering_quotes;
  v_request public.catering_requests;
  v_vendor public.vendors;
  v_bps integer;
  v_order uuid;
  v_start time;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select * into v_quote from public.catering_quotes where id = p_quote;
  if not found then
    raise exception 'This quote is no longer available.' using errcode = 'P0001';
  end if;
  select * into v_request from public.catering_requests
  where id = v_quote.request_id and customer_id = v_uid for update;
  if not found then
    raise exception 'This quote is no longer available.' using errcode = 'P0001';
  end if;
  if not public.catering_bookable(v_request) then
    raise exception 'This request can no longer be booked.' using errcode = 'P0001';
  end if;
  if v_quote.status <> 'sent' or v_quote.valid_until < (now() at time zone 'America/Vancouver')::date then
    raise exception 'This quote is no longer available.' using errcode = 'P0001';
  end if;
  select * into v_vendor from public.vendors where id = v_quote.vendor_id for update;
  if not public.vendor_is_listed(v_vendor) then
    raise exception 'This kitchen is not taking orders right now.' using errcode = 'P0001';
  end if;
  if not public.city_orders_open(v_request.city) then
    raise exception 'Ordering isn''t open in that city right now.' using errcode = 'P0001';
  end if;

  -- One checkout at a time per request.
  perform public.cancel_unpaid_order(o.id)
  from public.orders o join public.catering_quotes q on q.id = o.catering_quote_id
  where q.request_id = v_request.id and o.status = 'pending_payment';

  select coalesce(v_vendor.commission_bps, s.default_commission_bps) into v_bps from public.platform_settings s;
  insert into public.orders (customer_id, vendor_id, catering_quote_id, plan_name, what_is_in_a_meal, meals,
    customer_name, delivery_phone, delivery_city, delivery_address, delivery_notes, starts_on,
    subtotal_cents, delivery_fee_cents, total_cents, commission_bps, commission_cents)
  values (v_uid, v_vendor.id, v_quote.id, 'Catering for ' || v_request.guests || ' guests', left(v_quote.menu, 300), 1,
    trim(p_customer_name), p_phone, v_request.city, trim(p_address), nullif(trim(p_notes), ''), v_request.event_on,
    v_quote.food_cents, v_quote.delivery_fee_cents, v_quote.food_cents + v_quote.delivery_fee_cents, v_bps,
    round(v_quote.food_cents::numeric * v_bps / 10000)::integer)
  returning id into v_order;

  -- One delivery: the hour before the food should arrive.
  v_start := case when v_request.deliver_at < time '01:00' then time '00:00'
                  else v_request.deliver_at - interval '1 hour' end;
  insert into public.deliveries (order_id, vendor_id, deliver_on, window_start, window_end)
  values (v_order, v_vendor.id, v_request.event_on, v_start, v_request.deliver_at);

  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (v_uid, 'order.placed', 'orders', v_order::text,
          jsonb_build_object('vendor_id', v_vendor.id, 'catering_quote_id', v_quote.id));
  return v_order;
end;
$$;
revoke execute on function public.accept_catering_quote(uuid, text, text, text, text) from public, anon;
grant execute on function public.accept_catering_quote(uuid, text, text, text, text) to authenticated;

-- Server (service role): unpaid checkouts for a request, so their Stripe sessions can be expired before another.
create function public.catering_pending_checkouts(p_quote uuid)
returns table (order_id uuid, stripe_checkout_session_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.stripe_checkout_session_id
  from public.catering_quotes mine
  join public.catering_quotes q on q.request_id = mine.request_id
  join public.orders o on o.catering_quote_id = q.id
  where mine.id = p_quote and o.status = 'pending_payment';
$$;
revoke execute on function public.catering_pending_checkouts(uuid) from public, anon, authenticated;
grant execute on function public.catering_pending_checkouts(uuid) to service_role;

-- Booking follows the order. Paid: the request is booked and the other quotes declined. Declined by the kitchen:
-- the request opens again (if there is still time) and the other quotes come back. Cancelled by the customer
-- after paying: the request is closed.
create function public.catering_follow_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request uuid;
begin
  select q.request_id into v_request from public.catering_quotes q where q.id = new.catering_quote_id;
  if old.paid_at is null and new.paid_at is not null then
    update public.catering_requests set status = 'booked', booked_order_id = new.id, closed_at = null
    where id = v_request and status <> 'booked';
    if found then
      update public.catering_quotes set status = 'accepted' where id = new.catering_quote_id;
      update public.catering_quotes set status = 'declined'
      where request_id = v_request and id <> new.catering_quote_id and status = 'sent';
    end if;
  elsif new.status = 'declined' and old.status <> 'declined' then
    update public.catering_quotes set status = 'declined' where id = new.catering_quote_id;
    update public.catering_requests set status = 'open', booked_order_id = null
    where id = v_request and booked_order_id = new.id;
    if found then
      update public.catering_quotes set status = 'sent'
      where request_id = v_request and id <> new.catering_quote_id and status = 'declined';
    end if;
  elsif new.status = 'cancelled' and old.status <> 'cancelled' and old.paid_at is not null then
    update public.catering_requests set status = 'closed', booked_order_id = null, closed_at = now()
    where id = v_request and booked_order_id = new.id;
  end if;
  return new;
end;
$$;
revoke execute on function public.catering_follow_order() from public, anon, authenticated;
create trigger orders_catering_follow after update of status, paid_at on public.orders
  for each row when (new.catering_quote_id is not null) execute function public.catering_follow_order();

-- A catering booking is one event: it is never skipped, paused or moved, and never gets extra meals.
create function public.catering_delivery_fixed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.orders o where o.id = new.order_id and o.catering_quote_id is not null) then
    if tg_op = 'INSERT' and exists (select 1 from public.deliveries d where d.order_id = new.order_id) then
      raise exception 'A catering booking can''t be moved.' using errcode = 'P0001';
    end if;
    if tg_op = 'UPDATE' and new.status = 'skipped' then
      raise exception 'A catering booking can''t be skipped, paused or moved. Talk to the kitchen, or cancel it.'
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.catering_delivery_fixed() from public, anon, authenticated;
create trigger deliveries_catering_fixed before insert or update of status on public.deliveries
  for each row execute function public.catering_delivery_fixed();

-- A kitchen can't close a day it has a catering booking on: it declines or delivers it first.
create function public.closed_date_keeps_catering()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  select o.code into v_code
  from public.deliveries d join public.orders o on o.id = d.order_id
  where d.vendor_id = new.vendor_id and d.deliver_on = new.closed_on and o.catering_quote_id is not null
    and d.status in ('scheduled', 'out_for_delivery') and o.status in ('awaiting_kitchen', 'active')
  limit 1;
  if v_code is not null then
    raise exception 'You have catering booking % that day. Deliver it, or decline it so the customer is refunded, before closing the day.', v_code
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.closed_date_keeps_catering() from public, anon, authenticated;
create trigger vendor_closed_dates_keep_catering before insert on public.vendor_closed_dates
  for each row execute function public.closed_date_keeps_catering();

-- My orders knows which orders are catering, and catering meals are never "changeable" (no Skip button).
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
    'catering_request_id', (select q.request_id from public.catering_quotes q where q.id = o.catering_quote_id),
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
        'changeable', public.meal_changeable(d) and o.status in ('awaiting_kitchen', 'active')
                      and o.catering_quote_id is null)
        order by d.deliver_on), '[]')
      from public.deliveries d where d.order_id = o.id)
  )
  from public.orders o
  join public.vendors v on v.id = o.vendor_id
  where o.id = p_order and o.customer_id = (select auth.uid()) and o.status <> 'pending_payment';
$$;

-- Checkout knows a catering order (its request), to name it and to send the customer back to it on cancel.
drop function public.checkout_details(uuid);
create function public.checkout_details(p_order uuid)
returns table (
  order_id uuid, code text, kitchen_name text, kitchen_slug text, stripe_account_id text, plan_name text,
  meals smallint, subtotal_cents integer, delivery_fee_cents integer, total_cents integer,
  commission_cents integer, created_at timestamptz, catering_request_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.code, v.business_name, v.slug, v.stripe_account_id, o.plan_name, o.meals, o.subtotal_cents,
         o.delivery_fee_cents, o.total_cents, o.commission_cents, o.created_at, q.request_id
  from public.orders o
  join public.vendors v on v.id = o.vendor_id
  left join public.catering_quotes q on q.id = o.catering_quote_id
  where o.id = p_order and o.customer_id = (select auth.uid()) and o.status = 'pending_payment';
$$;
revoke execute on function public.checkout_details(uuid) from public, anon;
grant execute on function public.checkout_details(uuid) to authenticated;
