-- Milestone 6: the payout run. Kitchen payouts are manual on Stripe (set at account creation); this decides what
-- each kitchen is paid and when, from its ledger, which matches its Stripe balance:
--   balance  = every ledger entry that moves the kitchen's Stripe money (charges, our commission, refunds and their
--              commission refunds, transfer reversals, transfers to it, payouts). Disputes are records only.
--   held     = for each open order, what was paid for meals not delivered yet (failed meals stay held until an
--              admin refunds or credits them): payouts are for meals actually delivered (founder rule).
--   reserve  = the kitchen's reserve share while it is new (vendor_terms()), then paid out.
--   payable  = balance - held - reserve, never below zero, and nothing before the first-payout date
--              (first delivered meal + first_payout_delay_days).
-- A daily job drafts a payout for each kitchen whose schedule is due; admins check it, then approve (the server
-- makes the Stripe payout) or skip it.

create type public.payout_status as enum ('draft', 'paid', 'failed', 'skipped');

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id) on delete restrict,
  run_on date not null,
  status public.payout_status not null default 'draft',
  balance_cents integer not null,
  held_cents integer not null check (held_cents >= 0),
  reserve_cents integer not null check (reserve_cents >= 0),
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'CAD' check (currency = 'CAD'),
  stripe_payout_id text unique,
  note text check (char_length(note) <= 300),
  failure_code text,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (vendor_id, run_on),
  check ((status = 'paid') <= (stripe_payout_id is not null))
);
create index payouts_status_idx on public.payouts (status, run_on);

alter table public.payouts enable row level security;
create policy "Kitchens read their payouts" on public.payouts for select to authenticated
  using ((select public.owns_vendor(vendor_id)));
create policy "Admins read payouts" on public.payouts for select to authenticated
  using ((select public.is_admin()));
revoke all on public.payouts from anon, authenticated;
grant select on public.payouts to authenticated;
grant select on public.payouts to service_role;

-- What a kitchen can be paid now. The kitchen's owner, admins and the server may ask.
create function public.kitchen_payable(p_vendor uuid)
returns table (
  balance_cents integer, held_cents integer, reserve_cents integer, payable_cents integer,
  first_payout_on date, reserve_until date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t record;
  v_balance integer;
  v_held integer;
  v_reserve integer := 0;
  v_first date;
begin
  if not ((select public.owns_vendor(p_vendor)) or (select public.is_admin())
          or (select auth.role()) = 'service_role') then
    raise exception 'Not your kitchen' using errcode = '42501';
  end if;
  select * into t from public.vendor_terms(p_vendor);

  select coalesce(sum(amount_cents), 0)::integer into v_balance
  from public.ledger_entries
  where vendor_id = p_vendor
    and kind in ('charge', 'application_fee', 'refund', 'application_fee_refund', 'transfer_reversal',
                 'adjustment', 'payout');

  -- An order with every meal delivered holds nothing (not even the cents left by dividing by the meals).
  select coalesce(sum(case when delivered >= meals then 0 else greatest(0, o_net - per_meal * delivered) end), 0)::integer
    into v_held
  from (
    select
      (select coalesce(sum(l.amount_cents), 0) from public.ledger_entries l
       where l.order_id = o.id and l.kind in ('charge', 'application_fee', 'refund', 'application_fee_refund',
                                              'transfer_reversal')) as o_net,
      (o.total_cents - o.commission_cents) / o.meals as per_meal,
      o.meals,
      (select count(*) from public.deliveries d where d.order_id = o.id and d.status = 'delivered') as delivered
    from public.orders o
    where o.vendor_id = p_vendor and o.paid_at is not null and o.meals > 0
  ) per_order;

  select min(d.deliver_on) + t.first_payout_delay_days into v_first
  from public.deliveries d where d.vendor_id = p_vendor and d.status = 'delivered';

  if t.new_kitchen_until is not null and public.vancouver_today() < t.new_kitchen_until then
    v_reserve := greatest(0, (v_balance - v_held)) * t.reserve_bps / 10000;
  end if;

  return query select v_balance, v_held, v_reserve,
    case when v_first is null or public.vancouver_today() < v_first then 0
         else greatest(0, v_balance - v_held - v_reserve) end,
    v_first, t.new_kitchen_until;
end;
$$;

-- Server (daily job): drafts today's payouts for kitchens whose schedule is due and that can be paid. Returns how
-- many were drafted.
create function public.prepare_payouts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  t record;
  p record;
  v_today date := public.vancouver_today();
  v_last date;
  v_count integer := 0;
begin
  for v in select id from public.vendors where stripe_account_id is not null and payouts_enabled loop
    select * into t from public.vendor_terms(v.id);
    continue when extract(isodow from v_today) <> t.payout_weekday;
    select max(run_on) into v_last from public.payouts where vendor_id = v.id and status in ('draft', 'paid');
    continue when v_last is not null and v_today - v_last <
      case t.payout_frequency when 'weekly' then 6 when 'biweekly' then 13 else 27 end;
    select * into p from public.kitchen_payable(v.id);
    continue when p.payable_cents <= 0;
    insert into public.payouts (vendor_id, run_on, balance_cents, held_cents, reserve_cents, amount_cents)
    values (v.id, v_today, p.balance_cents, p.held_cents, p.reserve_cents, p.payable_cents)
    on conflict (vendor_id, run_on) do nothing;
    if found then v_count := v_count + 1; end if;
  end loop;
  return v_count;
end;
$$;

-- Admin: approve a draft. Returns the kitchen's Stripe account and the amount to pay, which is the draft's amount
-- or less if the kitchen's payable has dropped since (a refund in between). The server then makes the payout and
-- calls record_payout().
create function public.approve_payout(p_payout uuid)
returns table (stripe_account_id text, amount_cents integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payouts;
  v_payable integer;
begin
  if not (select public.is_admin()) then raise exception 'Admins only' using errcode = '42501'; end if;
  select * into p from public.payouts where id = p_payout for update;
  if not found then raise exception 'Payout not found' using errcode = 'P0002'; end if;
  if p.status <> 'draft' then raise exception 'This payout is already decided.' using errcode = 'P0001'; end if;
  select k.payable_cents into v_payable from public.kitchen_payable(p.vendor_id) k;
  if least(p.amount_cents, v_payable) <= 0 then
    raise exception 'Nothing can be paid to this kitchen now.' using errcode = 'P0001';
  end if;
  return query select v.stripe_account_id, least(p.amount_cents, v_payable)
  from public.vendors v where v.id = p.vendor_id;
end;
$$;

-- Server: the Stripe payout was made. Records it on the payout and in the ledger, once.
create function public.record_payout(p_payout uuid, p_stripe_payout text, p_amount integer, p_actor uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payouts;
begin
  update public.payouts
  set status = 'paid', stripe_payout_id = p_stripe_payout, amount_cents = p_amount,
      decided_by = p_actor, decided_at = now()
  where id = p_payout and status = 'draft'
  returning * into p;
  if not found then return; end if;
  insert into public.ledger_entries (vendor_id, kind, amount_cents, stripe_object_id, note)
  values (p.vendor_id, 'payout', -p_amount, p_stripe_payout, 'Payout of ' || to_char(p.run_on, 'Mon DD, YYYY'))
  on conflict (kind, stripe_object_id) do nothing;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (p_actor, 'payout.paid', 'payouts', p.id::text,
          jsonb_build_object('amount_cents', p_amount, 'stripe', p_stripe_payout));
end;
$$;

-- Server (webhook on the kitchen's account): the payout to the bank failed, so the money is back in the kitchen's
-- Stripe balance. Marks it failed and puts the amount back on the ledger, once.
create function public.record_payout_failed(p_stripe_payout text, p_failure_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payouts;
begin
  update public.payouts set status = 'failed', failure_code = left(p_failure_code, 100)
  where stripe_payout_id = p_stripe_payout and status = 'paid'
  returning * into p;
  if not found then return false; end if;
  insert into public.ledger_entries (vendor_id, kind, amount_cents, stripe_object_id, note)
  values (p.vendor_id, 'payout', p.amount_cents, p_stripe_payout || ':failed', 'Payout returned by the bank')
  on conflict (kind, stripe_object_id) do nothing;
  return true;
end;
$$;

-- Admin: skip a draft (with a reason). The money stays and is included in the next run.
create function public.skip_payout(p_payout uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then raise exception 'Admins only' using errcode = '42501'; end if;
  if char_length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'Say why the payout is skipped.' using errcode = 'P0001';
  end if;
  update public.payouts set status = 'skipped', note = trim(p_note), decided_by = (select auth.uid()),
    decided_at = now()
  where id = p_payout and status = 'draft';
  if not found then raise exception 'This payout is already decided.' using errcode = 'P0001'; end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'payout.skipped', 'payouts', p_payout::text, jsonb_build_object('note', p_note));
end;
$$;

revoke execute on function public.kitchen_payable(uuid) from public, anon;
revoke execute on function public.prepare_payouts() from public, anon, authenticated;
revoke execute on function public.approve_payout(uuid) from public, anon;
revoke execute on function public.record_payout(uuid, text, integer, uuid) from public, anon, authenticated;
revoke execute on function public.record_payout_failed(text, text) from public, anon, authenticated;
revoke execute on function public.skip_payout(uuid, text) from public, anon;
grant execute on function public.kitchen_payable(uuid) to authenticated, service_role;
grant execute on function public.prepare_payouts() to service_role;
grant execute on function public.approve_payout(uuid) to authenticated;
grant execute on function public.record_payout(uuid, text, integer, uuid) to service_role;
grant execute on function public.record_payout_failed(text, text) to service_role;
grant execute on function public.skip_payout(uuid, text) to authenticated;
