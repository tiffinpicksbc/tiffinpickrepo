-- Commission model, step 3 (founder, 2026-12-25: "Yes, start with 15% then 10% and 5%"; "$5 welcome credit for
-- kitchen customers"). Each new order's commission depends on who found the customer for that kitchen
-- (customer_sources):
--   found by us: the kitchen's rate (its own, else the default, 15%) for found_intro_months from their first order with
--     the kitchen, then found_later_commission_bps (10%);
--   the kitchen's own customer: own_customer_commission_bps (5%).
-- A kitchen with its own rate never pays more than it on any order. The rate and who found the customer are copied
-- onto the order, so later changes never touch it. Credits: on a kitchen's own customer's order a welcome credit is
-- worth at most own_welcome_credit_cents, and food from those orders earns no thank-you credits.

alter table public.orders add column customer_source public.customer_source;

-- Who found this customer for this kitchen, and the commission a new order would pay now.
create function public.commission_for(p_customer uuid, p_vendor uuid)
returns table (source public.customer_source, bps integer)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(c.source, 'platform'::public.customer_source),
         case
           when c.source = 'kitchen' then least(r.rate, s.own_customer_commission_bps)
           when coalesce(c.since, now()) + make_interval(months => s.found_intro_months) > now() then r.rate
           else least(r.rate, s.found_later_commission_bps)
         end
    from public.vendors v
    cross join public.platform_settings s
    cross join lateral (select coalesce(v.commission_bps, s.default_commission_bps) as rate) r
    left join public.customer_sources c on c.customer_id = p_customer and c.vendor_id = v.id
   where v.id = p_vendor and s.id;
$$;
revoke execute on function public.commission_for(uuid, uuid) from public, anon, authenticated;

-- Sets the commission of every new order (plans and catering). Fires before orders_apply_credit (name order), so a
-- credit is checked against this commission.
create function public.orders_apply_commission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  f record;
begin
  if new.status <> 'pending_payment' or new.customer_id is null then
    return new;
  end if;
  select * into f from public.commission_for(new.customer_id, new.vendor_id);
  new.customer_source := f.source;
  new.commission_bps := f.bps;
  new.commission_cents := round(new.subtotal_cents::numeric * f.bps / 10000)::integer;
  return new;
end;
$$;
revoke execute on function public.orders_apply_commission() from public, anon, authenticated;
create trigger orders_apply_commission before insert on public.orders
  for each row execute function public.orders_apply_commission();

-- The credit an order would use now, and what it is worth on it (a welcome credit is worth at most
-- own_welcome_credit_cents on a kitchen's own customer's order). Soonest to expire first; never more than the
-- commission.
create function public.usable_credit_for(p_customer uuid, p_subtotal integer, p_commission integer, p_own boolean)
returns table (id uuid, amount_cents integer)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, a.amount
    from public.customer_credits c
    cross join public.platform_settings s
    cross join lateral (
      select case when p_own and c.kind = 'launch' then least(c.amount_cents, s.own_welcome_credit_cents)
                  else c.amount_cents end as amount
    ) a
   where s.id and c.customer_id = p_customer and c.expires_at > now()
     and p_subtotal >= c.min_order_cents and a.amount > 0 and a.amount <= p_commission
     and not exists (select 1 from public.orders o where o.credit_id = c.id
                      and (o.status not in ('declined', 'cancelled') or o.status = 'cancelled' and o.paid_at is not null))
   order by c.expires_at, c.created_at
   limit 1;
$$;
revoke execute on function public.usable_credit_for(uuid, integer, integer, boolean) from public, anon, authenticated;

create or replace function public.orders_apply_credit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
begin
  if new.plan_id is null or new.status <> 'pending_payment' or new.credit_id is not null then
    return new;
  end if;
  perform public.grant_launch_credit(new.customer_id);
  select * into c
    from public.usable_credit_for(new.customer_id, new.subtotal_cents, new.commission_cents,
                                  new.customer_source = 'kitchen');
  if c.id is null then
    return new;
  end if;
  perform 1 from public.customer_credits where customer_credits.id = c.id for update;
  new.credit_id := c.id;
  new.credit_cents := c.amount_cents;
  new.total_cents := new.total_cents - c.amount_cents;
  new.commission_cents := new.commission_cents - c.amount_cents;
  return new;
end;
$$;

create or replace function public.my_credit_for_plan(p_plan uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_price integer;
  v_vendor uuid;
  f record;
  c record;
begin
  if auth.uid() is null then
    return 0;
  end if;
  perform public.grant_launch_credit(auth.uid());
  select p.price_cents, p.vendor_id into v_price, v_vendor
    from public.plans p where p.id = p_plan and p.deleted_at is null;
  if v_price is null then
    return 0;
  end if;
  select * into f from public.commission_for(auth.uid(), v_vendor);
  select * into c
    from public.usable_credit_for(auth.uid(), v_price, round(v_price::numeric * f.bps / 10000)::integer,
                                  f.source = 'kitchen');
  return coalesce(c.amount_cents, 0);
end;
$$;

drop function public.usable_credit(uuid, integer, integer);

-- Thank-you credits count food from orders where we found the customer (or placed before this step).
create or replace function public.deliveries_earn_credit()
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
   where o.customer_id = v_customer and o.plan_id is not null and o.paid_at is not null
     and o.customer_source is distinct from 'kitchen';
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
