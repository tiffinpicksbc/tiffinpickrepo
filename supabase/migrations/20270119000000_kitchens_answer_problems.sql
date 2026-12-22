-- Founder, 2026-12-22: a problem with a meal is between the customer and the kitchen, under the kitchen's own
-- policy. The kitchen answers each problem: a refund (up to that meal's price) or no refund, with a note the
-- customer sees. A refund takes our commission share back with it (the server refunds with `reverse_transfer`
-- and `refund_application_fee`), so it comes off the kitchen's next payout. Tiffin Picks no longer decides or pays
-- problem refunds. A meal the kitchen marks failed becomes a problem for it to answer the same way. A kitchen
-- with an unanswered problem gets no payout until it answers.

-- Who decided: the kitchen's owner now (resolved_by). kitchen_at_fault is no longer set.
drop function public.resolve_issue(uuid, integer, boolean, text);

-- Kitchen: answer a problem on one of its meals. Returns what the server needs to refund on Stripe.
create function public.answer_issue(p_issue uuid, p_refund_cents integer, p_note text)
returns table (payment_intent text, refund_cents integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  i public.issues;
  o public.orders;
  v_note text := nullif(trim(p_note), '');
  v_meal integer;
  v_left integer;
begin
  select * into i from public.issues where id = p_issue for update;
  if not found or not (select public.owns_vendor(i.vendor_id)) then
    raise exception 'Problem not found' using errcode = 'P0002';
  end if;
  if i.status <> 'open' then raise exception 'You have already answered this problem.' using errcode = 'P0001'; end if;
  select * into o from public.orders where id = i.order_id for update;
  v_meal := (o.total_cents + o.meals - 1) / o.meals;
  v_left := o.total_cents - o.refunded_cents - coalesce((
    select sum(x.refund_cents) from public.issues x
    where x.order_id = o.id and x.status = 'resolved' and x.stripe_refund_id is null), 0);
  if p_refund_cents is null or p_refund_cents < 0 or p_refund_cents > least(v_meal, v_left) then
    raise exception 'The refund must be between $0 and %.', to_char(least(v_meal, v_left) / 100.0, 'FM$999990.00')
      using errcode = 'P0001';
  end if;
  if p_refund_cents = 0 and char_length(coalesce(v_note, '')) < 5 then
    raise exception 'Tell the customer why there is no refund.' using errcode = 'P0001';
  end if;
  if char_length(coalesce(v_note, '')) > 1000 then
    raise exception 'Keep the note under 1,000 characters.' using errcode = 'P0001';
  end if;
  update public.issues
  set status = case when p_refund_cents > 0 then 'resolved' else 'rejected' end::public.issue_status,
      refund_cents = p_refund_cents, resolution_note = v_note,
      resolved_by = (select auth.uid()), resolved_at = now()
  where id = i.id;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'issue.answered', 'issues', i.id::text,
          jsonb_build_object('refund_cents', p_refund_cents, 'order_id', o.id));
  return query select o.stripe_payment_intent_id, p_refund_cents;
end;
$$;
revoke execute on function public.answer_issue(uuid, integer, text) from public, anon;
grant execute on function public.answer_issue(uuid, integer, text) to authenticated;

-- A meal marked failed becomes a problem for the kitchen to answer (once per meal).
create function public.open_issue_for_failed_meal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.issues (order_id, delivery_id, customer_id, vendor_id, kind, description)
  select o.id, new.id, o.customer_id, new.vendor_id, 'missing',
         left('Not delivered. The kitchen''s reason: ' || coalesce(new.failure_reason, 'none given'), 1000)
  from public.orders o where o.id = new.order_id
  on conflict (delivery_id) do nothing;
  return new;
end;
$$;
revoke execute on function public.open_issue_for_failed_meal() from public, anon, authenticated;
create trigger deliveries_failed_open_issue
  after update of status on public.deliveries
  for each row when (new.status = 'failed' and old.status is distinct from 'failed')
  execute function public.open_issue_for_failed_meal();

insert into public.issues (order_id, delivery_id, customer_id, vendor_id, kind, description)
select o.id, d.id, o.customer_id, d.vendor_id, 'missing',
       left('Not delivered. The kitchen''s reason: ' || coalesce(d.failure_reason, 'none given'), 1000)
from public.deliveries d join public.orders o on o.id = d.order_id
where d.status = 'failed'
on conflict (delivery_id) do nothing;

-- What a kitchen can be paid now (as in 20270110000000_payouts), except:
--   held: a failed meal stays held only until the kitchen answers its problem;
--   payable: nothing while the kitchen has an unanswered problem (open_issues says how many).
drop function public.kitchen_payable(uuid);
create function public.kitchen_payable(p_vendor uuid)
returns table (
  balance_cents integer, held_cents integer, reserve_cents integer, payable_cents integer,
  first_payout_on date, reserve_until date, open_issues integer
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
  v_open integer;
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

  -- An order with every meal settled holds nothing (not even the cents left by dividing by the meals). A meal is
  -- settled once delivered, or once it failed and the kitchen answered its problem.
  select coalesce(sum(case when settled >= meals then 0 else greatest(0, o_net - per_meal * settled) end), 0)::integer
    into v_held
  from (
    select
      (select coalesce(sum(l.amount_cents), 0) from public.ledger_entries l
       where l.order_id = o.id and l.kind in ('charge', 'application_fee', 'refund', 'application_fee_refund',
                                              'transfer_reversal')) as o_net,
      (o.total_cents - o.commission_cents) / o.meals as per_meal,
      o.meals,
      (select count(*) from public.deliveries d where d.order_id = o.id
         and (d.status = 'delivered'
              or (d.status = 'failed' and exists (select 1 from public.issues i
                                                  where i.delivery_id = d.id and i.status <> 'open')))) as settled
    from public.orders o
    where o.vendor_id = p_vendor and o.paid_at is not null and o.meals > 0
  ) per_order;

  select min(d.deliver_on) + t.first_payout_delay_days into v_first
  from public.deliveries d where d.vendor_id = p_vendor and d.status = 'delivered';

  select count(*)::integer into v_open from public.issues where vendor_id = p_vendor and status = 'open';

  if t.new_kitchen_until is not null and public.vancouver_today() < t.new_kitchen_until then
    v_reserve := greatest(0, (v_balance - v_held)) * t.reserve_bps / 10000;
  end if;

  return query select v_balance, v_held, v_reserve,
    case when v_first is null or public.vancouver_today() < v_first or v_open > 0 then 0
         else greatest(0, v_balance - v_held - v_reserve) end,
    v_first, t.new_kitchen_until, v_open;
end;
$$;
revoke execute on function public.kitchen_payable(uuid) from public, anon;
grant execute on function public.kitchen_payable(uuid) to authenticated, service_role;
