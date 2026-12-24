-- Referral minimum (founder, 2026-12-24): the inviter earns their credit only once the friend has a meal delivered
-- from a plan of at least credit_min_order_cents ($100, the same minimum every credit needs), not any plan.
create or replace function public.deliveries_reward_referral()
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
  select * into s from public.platform_settings where id;
  -- Only a plan of at least the credit minimum counts (the food price, before any credit). A smaller first plan
  -- leaves the referral open, so a later plan that qualifies still rewards the inviter.
  select lower(u.email) into v_email
    from public.orders o join auth.users u on u.id = o.customer_id
   where o.id = new.order_id and o.plan_id is not null and o.paid_at is not null
     and o.subtotal_cents >= s.credit_min_order_cents;
  if v_email is null then
    return new;
  end if;
  select * into r from public.referrals where referred_email = v_email and status = 'joined' for update;
  if r.id is null then
    return new;
  end if;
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
