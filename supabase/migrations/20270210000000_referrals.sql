-- Referrals (founder, 2026-12-24: "yes build referrals with $5"). Every customer has an invite link (/r/<code>).
-- A friend who joins the waitlist through it gets the usual waitlist welcome credit; once the friend's first plan
-- meal is delivered, the person who invited them gets a referral credit (referral_credit_cents, $5), at most
-- referral_monthly_limit (5) a month (Vancouver months). Like every credit it comes off the food and out of our
-- commission, only where the commission covers it, so the kitchen always earns the same. We never email the friend:
-- the customer shares their own link. Referrers see counts only, never who joined.
alter table public.platform_settings
  -- 0 switches referral credits off.
  add column referral_credit_cents integer not null default 500 check (referral_credit_cents between 0 and 5000),
  add column referral_monthly_limit integer not null default 5 check (referral_monthly_limit between 0 and 50);

alter table public.customer_credits drop constraint customer_credits_kind_check;
alter table public.customer_credits
  add constraint customer_credits_kind_check check (kind in ('launch', 'spend', 'referral'));

create table public.referral_codes (
  customer_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  created_at timestamptz not null default now()
);
alter table public.referral_codes enable row level security;
grant select on public.referral_codes to authenticated;
grant select on public.referral_codes to service_role;
create policy referral_codes_read on public.referral_codes
  for select to authenticated using (customer_id = auth.uid() or public.is_admin());

create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references auth.users (id) on delete cascade,
  -- The friend, by the email they joined the waitlist with (they may not have an account yet). Each email once.
  referred_email text not null unique check (referred_email = lower(referred_email)),
  status text not null default 'joined' check (status in ('joined', 'rewarded', 'over_limit')),
  credit_id uuid references public.customer_credits (id) on delete set null,
  rewarded_at timestamptz,
  created_at timestamptz not null default now()
);
create index referrals_referrer_idx on public.referrals (referrer_id, rewarded_at);
create index referrals_credit_idx on public.referrals (credit_id);
alter table public.referrals enable row level security;
grant select on public.referrals to authenticated;
grant select on public.referrals to service_role;
-- Admins only: a row names the friend's email, which the referrer never sees (my_referrals() gives counts).
create policy referrals_read on public.referrals for select to authenticated using (public.is_admin());

-- The signed-in customer's invite code, made on first use, with how many friends joined and how many earned a credit.
create function public.my_referrals()
returns table (code text, joined integer, rewarded integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select c.code into v_code from public.referral_codes c where c.customer_id = auth.uid();
  while v_code is null loop
    insert into public.referral_codes (customer_id, code)
    values (auth.uid(), (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
                           from generate_series(1, 8)))
    on conflict do nothing
    returning referral_codes.code into v_code;
  end loop;
  return query
    select v_code,
           (select count(*)::integer from public.referrals r where r.referrer_id = auth.uid()),
           (select count(*)::integer from public.referrals r where r.referrer_id = auth.uid() and r.status = 'rewarded');
end;
$$;
revoke execute on function public.my_referrals() from public, anon;
grant execute on function public.my_referrals() to authenticated;

-- Server only (waitlist action, service role): records that this email joined through this code. Refuses unknown
-- codes, people inviting themselves, and anyone already referred. Returns whether it was recorded.
create function public.record_referral(p_code text, p_email text)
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
  insert into public.referrals (referrer_id, referred_email)
  values (v_referrer, lower(btrim(p_email)))
  on conflict (referred_email) do nothing
  returning id into v_id;
  return v_id is not null;
end;
$$;
revoke execute on function public.record_referral(text, text) from public, anon, authenticated;
grant execute on function public.record_referral(text, text) to service_role;

-- When a referred friend's first plan meal is delivered, the referrer earns their credit (once per friend, within
-- the monthly limit; past it the referral is closed as over_limit).
create function public.deliveries_reward_referral()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.platform_settings;
  r public.referrals;
  v_email text;
  v_month_start timestamptz;
  v_credit uuid;
begin
  if new.status <> 'delivered' or old.status = 'delivered' then
    return new;
  end if;
  select lower(u.email) into v_email
    from public.orders o join auth.users u on u.id = o.customer_id
   where o.id = new.order_id and o.plan_id is not null and o.paid_at is not null;
  if v_email is null then
    return new;
  end if;
  select * into r from public.referrals where referred_email = v_email and status = 'joined' for update;
  if r.id is null then
    return new;
  end if;
  select * into s from public.platform_settings where id;
  if s.referral_credit_cents < 100 then
    return new;
  end if;
  v_month_start := date_trunc('month', now() at time zone 'America/Vancouver') at time zone 'America/Vancouver';
  if (select count(*) from public.referrals
       where referrer_id = r.referrer_id and status = 'rewarded' and rewarded_at >= v_month_start)
     >= s.referral_monthly_limit then
    update public.referrals set status = 'over_limit' where id = r.id;
    return new;
  end if;
  insert into public.customer_credits (customer_id, kind, amount_cents, min_order_cents, expires_at)
  values (r.referrer_id, 'referral', s.referral_credit_cents, s.credit_min_order_cents,
          now() + make_interval(days => s.credit_days))
  returning id into v_credit;
  update public.referrals set status = 'rewarded', credit_id = v_credit, rewarded_at = now() where id = r.id;
  return new;
end;
$$;
revoke execute on function public.deliveries_reward_referral() from public, anon, authenticated;
create trigger deliveries_reward_referral after update of status on public.deliveries
  for each row execute function public.deliveries_reward_referral();

-- credit_rules() gains the referral amounts (copy on the account page).
drop function public.credit_rules();
create function public.credit_rules()
returns table (launch_credit_cents integer, credit_amount_cents integer, credit_every_cents integer,
               credit_min_order_cents integer, credit_days integer, referral_credit_cents integer,
               referral_monthly_limit integer)
language sql
stable
security definer
set search_path = ''
as $$
  select launch_credit_cents, credit_amount_cents, credit_every_cents, credit_min_order_cents, credit_days,
         referral_credit_cents, referral_monthly_limit
    from public.platform_settings where id;
$$;
revoke execute on function public.credit_rules() from public;
grant execute on function public.credit_rules() to anon, authenticated;

create function public.set_referral_rules(p_referral_credit_cents integer, p_referral_monthly_limit integer)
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
     set referral_credit_cents = p_referral_credit_cents, referral_monthly_limit = p_referral_monthly_limit
   where id;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (auth.uid(), 'set_referral_rules', 'platform_settings', 'true',
          jsonb_build_object('amount', p_referral_credit_cents, 'monthly_limit', p_referral_monthly_limit));
end;
$$;
revoke execute on function public.set_referral_rules(integer, integer) from public, anon;
grant execute on function public.set_referral_rules(integer, integer) to authenticated;
