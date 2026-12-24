-- Tiffin Picks credit (founder, 2026-12-23: "yes build all"; changes the "no loyalty in the MVP" rule).
--   Launch credit: a customer who joined the waitlist gets one credit for their first order.
--   Spend credit: for every `credit_every_cents` of food delivered, a customer earns one credit.
-- A credit comes off the food price at checkout, and our commission goes down by the same amount, so the kitchen
-- earns exactly what it would without it: we pay for credits out of our commission, never the kitchen. A credit is
-- used only on an order whose commission covers it, so we never lose money on an order. Credits expire after
-- `credit_days`. Amounts live in platform_settings and admins change them on /admin/terms.

alter table public.platform_settings
  add column launch_credit_cents integer not null default 1000 check (launch_credit_cents between 0 and 5000),
  add column credit_amount_cents integer not null default 1000 check (credit_amount_cents between 0 and 5000),
  -- 0 switches spend credits off.
  add column credit_every_cents integer not null default 30000 check (credit_every_cents between 0 and 1000000),
  add column credit_min_order_cents integer not null default 10000 check (credit_min_order_cents between 0 and 100000),
  add column credit_days integer not null default 60 check (credit_days between 7 and 365);

create table public.customer_credits (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('launch', 'spend')),
  amount_cents integer not null check (amount_cents between 100 and 5000),
  min_order_cents integer not null check (min_order_cents >= 0),
  currency text not null default 'CAD' check (currency = 'CAD'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index customer_credits_customer_idx on public.customer_credits (customer_id, expires_at);
-- One launch credit per customer, ever.
create unique index customer_credits_one_launch on public.customer_credits (customer_id) where kind = 'launch';
alter table public.customer_credits enable row level security;
grant select on public.customer_credits to authenticated;
grant select on public.customer_credits to service_role;
create policy customer_credits_read on public.customer_credits
  for select to authenticated using (customer_id = auth.uid() or public.is_admin());

-- The order carries the credit it used. total = subtotal + delivery + tax - credit; commission_cents is already
-- reduced by the credit (it is the application fee Stripe takes), so the kitchen still gets total - commission.
alter table public.orders
  add column credit_id uuid references public.customer_credits (id) on delete restrict,
  add column credit_cents integer not null default 0 check (credit_cents >= 0 and credit_cents <= subtotal_cents);
alter table public.orders drop constraint orders_check;
alter table public.orders
  add constraint orders_total_cents_check
  check (total_cents = subtotal_cents + delivery_fee_cents + tax_cents - credit_cents);
-- A credit is spent by one order. An order that was never paid, or that the kitchen declined, gives it back.
create unique index orders_credit_once on public.orders (credit_id)
  where credit_id is not null and status not in ('declined', 'cancelled')
     or credit_id is not null and status = 'cancelled' and paid_at is not null;

-- Gives a customer their launch credit if they are on the waitlist, have no paid order yet and never had one.
create function public.grant_launch_credit(p_customer uuid)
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
     or exists (select 1 from public.orders where customer_id = p_customer and paid_at is not null)
     or not exists (select 1 from public.waitlist_students w join auth.users u on lower(u.email) = lower(w.email)
                    where u.id = p_customer and w.deleted_at is null) then
    return;
  end if;
  insert into public.customer_credits (customer_id, kind, amount_cents, min_order_cents, expires_at)
  values (p_customer, 'launch', s.launch_credit_cents, s.credit_min_order_cents,
          now() + make_interval(days => s.credit_days))
  on conflict do nothing;
end;
$$;
revoke execute on function public.grant_launch_credit(uuid) from public, anon, authenticated;

-- The credit an order of `p_subtotal` with `p_commission` would use now: soonest to expire first.
create function public.usable_credit(p_customer uuid, p_subtotal integer, p_commission integer)
returns public.customer_credits
language sql
stable
security definer
set search_path = ''
as $$
  select c.* from public.customer_credits c
   where c.customer_id = p_customer and c.expires_at > now()
     and p_subtotal >= c.min_order_cents and c.amount_cents <= p_commission
     and not exists (select 1 from public.orders o where o.credit_id = c.id
                      and (o.status not in ('declined', 'cancelled') or o.status = 'cancelled' and o.paid_at is not null))
   order by c.expires_at, c.created_at
   limit 1;
$$;
revoke execute on function public.usable_credit(uuid, integer, integer) from public, anon, authenticated;

-- Applies a credit to a new plan order (place_order() inserts it). Catering bookings don't use credits.
create function public.orders_apply_credit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.customer_credits;
begin
  if new.plan_id is null or new.status <> 'pending_payment' or new.credit_id is not null then
    return new;
  end if;
  perform public.grant_launch_credit(new.customer_id);
  c := public.usable_credit(new.customer_id, new.subtotal_cents, new.commission_cents);
  if c.id is null then
    return new;
  end if;
  perform 1 from public.customer_credits where id = c.id for update;
  new.credit_id := c.id;
  new.credit_cents := c.amount_cents;
  new.total_cents := new.total_cents - c.amount_cents;
  new.commission_cents := new.commission_cents - c.amount_cents;
  return new;
end;
$$;
revoke execute on function public.orders_apply_credit() from public, anon, authenticated;
create trigger orders_apply_credit before insert on public.orders
  for each row execute function public.orders_apply_credit();

-- Spend credits: each time a meal is delivered, a customer earns a credit for every credit_every_cents of food
-- delivered to them (food price per meal, before any credit). Refunded meals are never delivered, so they don't count.
create function public.deliveries_earn_credit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.platform_settings;
  v_customer uuid;
  v_spent numeric;
  v_due integer;
begin
  if new.status <> 'delivered' or old.status = 'delivered' then
    return new;
  end if;
  select * into s from public.platform_settings where id;
  if s.credit_every_cents = 0 or s.credit_amount_cents < 100 then
    return new;
  end if;
  select customer_id into v_customer from public.orders where id = new.order_id;
  select coalesce(sum(o.subtotal_cents::numeric / o.meals * (
           select count(*) from public.deliveries d where d.order_id = o.id and d.status = 'delivered')), 0)
    into v_spent
    from public.orders o
   where o.customer_id = v_customer and o.plan_id is not null and o.paid_at is not null;
  v_due := floor(v_spent / s.credit_every_cents)::integer
           - (select count(*) from public.customer_credits where customer_id = v_customer and kind = 'spend');
  if v_due > 0 then
    insert into public.customer_credits (customer_id, kind, amount_cents, min_order_cents, expires_at)
    select v_customer, 'spend', s.credit_amount_cents, s.credit_min_order_cents,
           now() + make_interval(days => s.credit_days)
      from generate_series(1, v_due);
  end if;
  return new;
end;
$$;
revoke execute on function public.deliveries_earn_credit() from public, anon, authenticated;
create trigger deliveries_earn_credit after update of status on public.deliveries
  for each row execute function public.deliveries_earn_credit();

-- The signed-in customer's credits, granting the launch credit first if they qualify.
create function public.my_credits()
returns table (id uuid, kind text, amount_cents integer, min_order_cents integer, expires_at timestamptz,
               used_on text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return;
  end if;
  perform public.grant_launch_credit(auth.uid());
  return query
    select c.id, c.kind, c.amount_cents, c.min_order_cents, c.expires_at,
           (select o.code from public.orders o where o.credit_id = c.id
               and (o.status not in ('declined', 'cancelled') or o.status = 'cancelled' and o.paid_at is not null)
             limit 1)
      from public.customer_credits c
     where c.customer_id = auth.uid()
     order by c.expires_at desc;
end;
$$;
revoke execute on function public.my_credits() from public, anon;
grant execute on function public.my_credits() to authenticated;

-- The credit an order of this plan would get now (0 if none), for the order page. Same rate as place_order().
create function public.my_credit_for_plan(p_plan uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_price integer;
  v_bps integer;
  c public.customer_credits;
begin
  if auth.uid() is null then
    return 0;
  end if;
  perform public.grant_launch_credit(auth.uid());
  select p.price_cents, coalesce(v.commission_bps, s.default_commission_bps)
    into v_price, v_bps
    from public.plans p join public.vendors v on v.id = p.vendor_id cross join public.platform_settings s
   where p.id = p_plan and p.deleted_at is null and s.id;
  if v_price is null then
    return 0;
  end if;
  c := public.usable_credit(auth.uid(), v_price, round(v_price::numeric * v_bps / 10000)::integer);
  return coalesce(c.amount_cents, 0);
end;
$$;
revoke execute on function public.my_credit_for_plan(uuid) from public, anon;
grant execute on function public.my_credit_for_plan(uuid) to authenticated;

-- For copy on public pages ("Join the waitlist and get $10 off your first order"). Amounts only.
create function public.credit_rules()
returns table (launch_credit_cents integer, credit_amount_cents integer, credit_every_cents integer,
               credit_min_order_cents integer, credit_days integer)
language sql
stable
security definer
set search_path = ''
as $$
  select launch_credit_cents, credit_amount_cents, credit_every_cents, credit_min_order_cents, credit_days
    from public.platform_settings where id;
$$;
revoke execute on function public.credit_rules() from public;
grant execute on function public.credit_rules() to anon, authenticated;

create function public.set_credit_rules(
  p_launch_credit_cents integer,
  p_credit_amount_cents integer,
  p_credit_every_cents integer,
  p_credit_min_order_cents integer,
  p_credit_days integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can change settings' using errcode = '42501';
  end if;
  update public.platform_settings
     set launch_credit_cents = p_launch_credit_cents, credit_amount_cents = p_credit_amount_cents,
         credit_every_cents = p_credit_every_cents, credit_min_order_cents = p_credit_min_order_cents,
         credit_days = p_credit_days
   where id;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (auth.uid(), 'set_credit_rules', 'platform_settings', 'true',
          jsonb_build_object('launch', p_launch_credit_cents, 'amount', p_credit_amount_cents,
                             'every', p_credit_every_cents, 'min_order', p_credit_min_order_cents,
                             'days', p_credit_days));
end;
$$;
revoke execute on function public.set_credit_rules(integer, integer, integer, integer, integer) from public, anon;
grant execute on function public.set_credit_rules(integer, integer, integer, integer, integer) to authenticated;
