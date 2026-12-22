-- Milestone 6: problems with a meal. A customer reports an issue on a meal that went out (with a photo if
-- they want); admins decide. A refund is either the kitchen's responsibility (it comes back from the kitchen's
-- transfer, so off its next payout) or Tiffin Picks' (goodwill, or customer fraud when the kitchen delivered
-- properly: founder's accountability rules). Admins can also take money back from a kitchen, or credit it,
-- without a refund (e.g. a chargeback or dispute fee the kitchen caused).

create type public.issue_kind as enum ('missing', 'late', 'wrong_item', 'quality', 'allergen', 'other');
create type public.issue_status as enum ('open', 'resolved', 'rejected');

create table public.issues (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  delivery_id uuid not null references public.deliveries (id) on delete restrict,
  customer_id uuid not null references auth.users (id) on delete restrict,
  vendor_id uuid not null references public.vendors (id) on delete restrict,
  kind public.issue_kind not null,
  description text not null check (char_length(description) between 10 and 1000),
  -- Private bucket "issue-photos": <customer_id>/<random>.<ext>
  photo_path text check (photo_path like customer_id::text || '/%'),
  status public.issue_status not null default 'open',
  resolution_note text check (char_length(resolution_note) <= 1000),
  refund_cents integer check (refund_cents >= 0),
  kitchen_at_fault boolean,
  -- The Stripe refund, once made (null when there is no refund or it has not gone through yet).
  stripe_refund_id text unique,
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'open') = (resolved_at is null)),
  unique (delivery_id)
);
create index issues_status_idx on public.issues (status, created_at);
create index issues_vendor_idx on public.issues (vendor_id, created_at desc);
create index issues_order_idx on public.issues (order_id);

alter table public.issues enable row level security;

create policy "Customers read their own issues"
  on public.issues for select to authenticated
  using (customer_id = (select auth.uid()));
create policy "Kitchens read issues on their orders"
  on public.issues for select to authenticated
  using ((select public.owns_vendor(vendor_id)));
create policy "Admins read all issues"
  on public.issues for select to authenticated
  using ((select public.is_admin()));

revoke all on public.issues from anon, authenticated;
grant select on public.issues to authenticated;
grant select, update on public.issues to service_role;

-- Photos: customers upload into their own folder; customers, the kitchen concerned and admins read them
-- through short-lived signed URLs made on the server.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('issue-photos', 'issue-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic']);

create policy "Customers upload issue photos into their own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'issue-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Customers read their own issue photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'issue-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Kitchens read photos of issues on their orders"
  on storage.objects for select to authenticated
  using (bucket_id = 'issue-photos' and exists (
    select 1 from public.issues i where i.photo_path = name and (select public.owns_vendor(i.vendor_id))));
create policy "Admins read issue photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'issue-photos' and (select public.is_admin()));

-- Customer: report a problem with one meal that went out, within 7 days of it. One report per meal.
create function public.report_issue(
  p_delivery uuid, p_kind public.issue_kind, p_description text, p_photo_path text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  d public.deliveries;
  o public.orders;
  v_id uuid;
begin
  select * into d from public.deliveries where id = p_delivery;
  if found then select * into o from public.orders where id = d.order_id; end if;
  if not found or o.customer_id is distinct from v_uid then
    raise exception 'Meal not found' using errcode = 'P0002';
  end if;
  if d.status not in ('out_for_delivery', 'delivered', 'failed') then
    raise exception 'You can report a problem once a meal has gone out.' using errcode = 'P0001';
  end if;
  if d.deliver_on < public.vancouver_today() - 7 then
    raise exception 'Problems can be reported up to 7 days after the meal.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.issues where delivery_id = d.id) then
    raise exception 'You have already reported a problem with this meal.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.issues where customer_id = v_uid and created_at > now() - interval '1 day') >= 5 then
    raise exception 'You have reported several problems today. Please contact us instead.' using errcode = 'P0001';
  end if;
  if p_photo_path is not null and p_photo_path not like v_uid::text || '/%' then
    raise exception 'Photo not found' using errcode = 'P0002';
  end if;
  insert into public.issues (order_id, delivery_id, customer_id, vendor_id, kind, description, photo_path)
  values (o.id, d.id, v_uid, o.vendor_id, p_kind, trim(p_description), p_photo_path)
  returning id into v_id;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (v_uid, 'issue.reported', 'issues', v_id::text, jsonb_build_object('order_id', o.id, 'kind', p_kind));
  return v_id;
end;
$$;

-- Admin: decide an issue. A refund (at most what is left to refund on the order) is made by the server on
-- Stripe afterwards, and its id stored with record_issue_refund(). Returns what the server needs.
create function public.resolve_issue(
  p_issue uuid, p_refund_cents integer, p_kitchen_at_fault boolean, p_note text
)
returns table (payment_intent text, refund_cents integer, kitchen_at_fault boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  i public.issues;
  o public.orders;
  v_left integer;
begin
  if not (select public.is_admin()) then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  select * into i from public.issues where id = p_issue for update;
  if not found then raise exception 'Issue not found' using errcode = 'P0002'; end if;
  if i.status <> 'open' then raise exception 'This issue is already decided.' using errcode = 'P0001'; end if;
  select * into o from public.orders where id = i.order_id for update;
  v_left := o.total_cents - o.refunded_cents - coalesce((
    select sum(x.refund_cents) from public.issues x
    where x.order_id = o.id and x.status = 'resolved' and x.stripe_refund_id is null), 0);
  if p_refund_cents is null or p_refund_cents < 0 or p_refund_cents > v_left then
    raise exception 'The refund must be between $0 and what is left on the order.' using errcode = 'P0001';
  end if;
  if p_kitchen_at_fault is null then
    raise exception 'Say whether the kitchen is responsible.' using errcode = 'P0001';
  end if;
  update public.issues
  set status = case when p_refund_cents > 0 or p_kitchen_at_fault then 'resolved' else 'rejected' end::public.issue_status,
      refund_cents = p_refund_cents, kitchen_at_fault = p_kitchen_at_fault,
      resolution_note = nullif(trim(p_note), ''), resolved_by = (select auth.uid()), resolved_at = now()
  where id = i.id;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'issue.resolved', 'issues', i.id::text,
          jsonb_build_object('refund_cents', p_refund_cents, 'kitchen_at_fault', p_kitchen_at_fault));
  return query select o.stripe_payment_intent_id, p_refund_cents, p_kitchen_at_fault;
end;
$$;

-- Server (service role), after checking the admin: money taken back from a kitchen (a transfer reversal,
-- negative) or sent to it (a transfer, positive) on Stripe, recorded once per Stripe object and audited. Issue
-- refunds the kitchen is responsible for and admin deductions and credits all go through here, so a kitchen's
-- ledger always matches its Stripe balance and the payout run never pays out money that was taken back.
create function public.record_kitchen_money(
  p_vendor uuid, p_order uuid, p_kind public.ledger_kind, p_amount_cents integer, p_stripe_object text,
  p_note text, p_actor uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_kind not in ('transfer_reversal', 'adjustment') then
    raise exception 'Only transfer reversals and adjustments are recorded here' using errcode = '22023';
  end if;
  if p_kind = 'transfer_reversal' and p_amount_cents >= 0 then
    raise exception 'A transfer reversal takes money back' using errcode = '22023';
  end if;
  if p_stripe_object is null or p_amount_cents = 0 or char_length(trim(coalesce(p_note, ''))) < 5 then
    raise exception 'Stripe object, amount and reason are required' using errcode = '22023';
  end if;
  insert into public.ledger_entries (vendor_id, order_id, kind, amount_cents, stripe_object_id, note)
  values (p_vendor, p_order, p_kind, p_amount_cents, p_stripe_object, left(trim(p_note), 300))
  on conflict (kind, stripe_object_id) do nothing;
  if found then
    insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
    values (p_actor, 'ledger.' || p_kind, 'vendors', p_vendor::text,
            jsonb_build_object('amount_cents', p_amount_cents, 'order_id', p_order, 'stripe', p_stripe_object));
  end if;
end;
$$;

-- Server (service role): the Stripe refund for an issue went through.
create function public.record_issue_refund(p_issue uuid, p_refund text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.issues set stripe_refund_id = p_refund where id = p_issue and stripe_refund_id is null;
$$;

revoke execute on function public.report_issue(uuid, public.issue_kind, text, text) from public, anon;
revoke execute on function public.resolve_issue(uuid, integer, boolean, text) from public, anon;
revoke execute on function public.record_kitchen_money(uuid, uuid, public.ledger_kind, integer, text, text, uuid)
  from public, anon, authenticated;
revoke execute on function public.record_issue_refund(uuid, text) from public, anon, authenticated;
grant execute on function public.report_issue(uuid, public.issue_kind, text, text) to authenticated;
grant execute on function public.resolve_issue(uuid, integer, boolean, text) to authenticated;
grant execute on function public.record_kitchen_money(uuid, uuid, public.ledger_kind, integer, text, text, uuid)
  to service_role;
grant execute on function public.record_issue_refund(uuid, text) to service_role;
