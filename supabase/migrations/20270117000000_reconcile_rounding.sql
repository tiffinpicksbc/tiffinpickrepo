-- Stripe check: refunds with `reverse_transfer` take back the kitchen's share in proportion, and the commission
-- refund is proportional too; Stripe rounds each to the cent. Our ledger records the refund and the commission
-- refund, so after a partial refund the kitchen's Stripe balance can differ from its ledger by up to 1 cent per
-- refund. kitchen_ledger_balances() now also returns that allowance; differences within it are not findings.

drop function public.kitchen_ledger_balances();
create function public.kitchen_ledger_balances()
returns table (vendor_id uuid, stripe_account_id text, balance_cents bigint, rounding_allowance_cents bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select v.id, v.stripe_account_id,
         coalesce((select sum(l.amount_cents) from public.ledger_entries l
                   where l.vendor_id = v.id
                     and l.kind in ('charge', 'application_fee', 'refund', 'application_fee_refund',
                                    'transfer_reversal', 'adjustment', 'payout')), 0),
         (select count(*) from public.ledger_entries l where l.vendor_id = v.id and l.kind = 'refund')
  from public.vendors v
  where v.stripe_account_id is not null
  order by v.id;
$$;
revoke execute on function public.kitchen_ledger_balances() from public, anon, authenticated;
grant execute on function public.kitchen_ledger_balances() to service_role;
