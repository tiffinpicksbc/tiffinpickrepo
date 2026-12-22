-- Daily Stripe reconciliation (founder, 2026-12-22: "a money ledger and a daily Stripe reconciliation").
-- The `stripe-reconcile` job reads Stripe (never writes) and compares it with our books:
--   kitchen_balance      a kitchen's Stripe balance (available + pending) against its ledger balance;
--   charge_not_recorded  a paid charge for an order that has no 'charge' ledger entry;
--   refund_total         what Stripe has refunded on an order's charge against orders.refunded_cents.
-- Each difference becomes a finding that admins check at /admin/reconciliation. Findings hold ids and amounts,
-- never personal data.

create table public.reconciliation_findings (
  id uuid primary key default gen_random_uuid(),
  run_on date not null,
  kind text not null check (kind in ('kitchen_balance', 'charge_not_recorded', 'refund_total')),
  -- The thing compared: a kitchen id or a Stripe charge id.
  subject text not null check (char_length(subject) between 1 and 100),
  vendor_id uuid references public.vendors (id) on delete restrict,
  order_id uuid references public.orders (id) on delete restrict,
  expected_cents integer not null, -- what our books say
  actual_cents integer not null,   -- what Stripe says
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id),
  resolution_note text check (char_length(resolution_note) between 3 and 500),
  created_at timestamptz not null default now(),
  unique (run_on, kind, subject),
  check ((resolved_at is null) = (resolution_note is null))
);
create index reconciliation_open_idx on public.reconciliation_findings (created_at) where resolved_at is null;

alter table public.reconciliation_findings enable row level security;
create policy "Admins read reconciliation findings" on public.reconciliation_findings for select to authenticated
  using ((select public.is_admin()));
grant select on public.reconciliation_findings to authenticated;
grant select, insert on public.reconciliation_findings to service_role;

-- What our books say each kitchen with a Stripe account holds (the same kinds as kitchen_payable()'s balance).
create function public.kitchen_ledger_balances()
returns table (vendor_id uuid, stripe_account_id text, balance_cents bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select v.id, v.stripe_account_id,
         coalesce((select sum(l.amount_cents) from public.ledger_entries l
                   where l.vendor_id = v.id
                     and l.kind in ('charge', 'application_fee', 'refund', 'application_fee_refund',
                                    'transfer_reversal', 'adjustment', 'payout')), 0)
  from public.vendors v
  where v.stripe_account_id is not null
  order by v.id;
$$;
revoke execute on function public.kitchen_ledger_balances() from public, anon, authenticated;
grant execute on function public.kitchen_ledger_balances() to service_role;

-- Our books for a list of Stripe charges: the order, whether the charge is on the ledger, the refunded total.
create function public.ledger_for_charges(p_charges text[], p_payment_intents text[])
returns table (charge_id text, order_id uuid, vendor_id uuid, recorded boolean, refunded_cents integer)
language sql
stable
security definer
set search_path = ''
as $$
  select c.charge_id, o.id, o.vendor_id,
         exists (select 1 from public.ledger_entries l where l.kind = 'charge' and l.stripe_object_id = c.charge_id),
         o.refunded_cents
  from unnest(p_charges, p_payment_intents) as c(charge_id, payment_intent)
  left join public.orders o on o.stripe_payment_intent_id = c.payment_intent;
$$;
revoke execute on function public.ledger_for_charges(text[], text[]) from public, anon, authenticated;
grant execute on function public.ledger_for_charges(text[], text[]) to service_role;

-- Admin: mark a finding checked, saying what was found or done.
create function public.resolve_reconciliation_finding(p_finding uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'Say what you found or did.' using errcode = 'P0001';
  end if;
  update public.reconciliation_findings
     set resolved_at = now(), resolved_by = (select auth.uid()), resolution_note = trim(p_note)
   where id = p_finding and resolved_at is null;
  if not found then
    raise exception 'Finding not found or already checked' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'reconciliation.resolved', 'reconciliation_findings', p_finding::text, '{}');
end;
$$;
revoke execute on function public.resolve_reconciliation_finding(uuid, text) from public, anon;
grant execute on function public.resolve_reconciliation_finding(uuid, text) to authenticated;
