-- Milestone 5: kitchens accept or decline paid orders, and dispatch meals (out for delivery, delivered with an
-- optional drop-off photo, failed with a reason). Every change goes through an owner-only security-definer
-- function that allows it only from the right state and writes to audit_log. Nobody signed in writes the
-- tables directly (unchanged from the orders foundation).

-- ---------------------------------------------------------------------------
-- Orders: accepting and declining.
-- ---------------------------------------------------------------------------

alter table public.orders
  add column accepted_at timestamptz,
  add column declined_at timestamptz,
  add column decline_reason text check (char_length(decline_reason) between 3 and 300),
  -- The full refund when a kitchen declines a paid order, kept so a retry never refunds twice:
  -- not_needed = nothing was charged through Stripe (sample data); pending = the server still has to ask Stripe;
  -- requested = Stripe accepted the refund (stripe id below). The ledger records it from Stripe's events.
  add column decline_refund_status text check (decline_refund_status in ('not_needed', 'pending', 'requested')),
  add column decline_refund_id text unique,
  add constraint orders_declined_has_reason check (
    status <> 'declined' or (decline_reason is not null and declined_at is not null and decline_refund_status is not null)
  ),
  add constraint orders_refund_id_when_requested check (
    (decline_refund_status = 'requested') = (decline_refund_id is not null)
  );

-- Accepts a paid order waiting for the kitchen. Owner only, and only while the kitchen is approved.
create function public.accept_order(p_order uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order for update;
  if not found or not (select public.owns_vendor(v_order.vendor_id)) or v_order.status = 'pending_payment' then
    raise exception 'No such order' using errcode = '42501';
  end if;
  if v_order.status <> 'awaiting_kitchen' then
    raise exception 'This order is no longer waiting for you' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.vendors where id = v_order.vendor_id and status = 'approved') then
    raise exception 'Your kitchen must be approved to accept orders' using errcode = 'P0001';
  end if;

  update public.orders set status = 'active', accepted_at = now() where id = p_order;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'accept_order', 'orders', p_order::text, jsonb_build_object('code', v_order.code));
end;
$$;

-- Declines a paid order waiting for the kitchen: every scheduled meal is cancelled and a full refund is due.
-- The server then asks Stripe for the refund and records it with record_decline_refund(). Declining an order
-- that is already declined changes nothing, so a retried request is safe.
create function public.decline_order(p_order uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_reason text := nullif(trim(p_reason), '');
begin
  select * into v_order from public.orders where id = p_order for update;
  if not found or not (select public.owns_vendor(v_order.vendor_id)) or v_order.status = 'pending_payment' then
    raise exception 'No such order' using errcode = '42501';
  end if;
  if v_order.status = 'declined' then
    return;
  end if;
  if v_order.status <> 'awaiting_kitchen' then
    raise exception 'This order is no longer waiting for you' using errcode = 'P0001';
  end if;
  if v_reason is null or char_length(v_reason) not between 3 and 300 then
    raise exception 'Give the customer a short reason' using errcode = 'P0001';
  end if;

  update public.orders
  set status = 'declined',
      declined_at = now(),
      decline_reason = v_reason,
      decline_refund_status = case when stripe_payment_intent_id is null then 'not_needed' else 'pending' end
  where id = p_order;
  update public.deliveries set status = 'cancelled' where order_id = p_order and status = 'scheduled';
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'decline_order', 'orders', p_order::text,
          jsonb_build_object('code', v_order.code, 'reason', v_reason));
end;
$$;

-- Records that Stripe accepted the decline refund. Server only (service role), after the Stripe call.
create function public.record_decline_refund(p_order uuid, p_refund_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_refund_id is null or p_refund_id !~ '^re_[A-Za-z0-9]+$' then
    raise exception 'Not a Stripe refund id' using errcode = 'P0001';
  end if;
  update public.orders
  set decline_refund_status = 'requested', decline_refund_id = p_refund_id
  where id = p_order and status = 'declined' and decline_refund_status = 'pending';
  if found then
    insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
    values (null, 'decline_refund_requested', 'orders', p_order::text, jsonb_build_object('refund', p_refund_id));
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Deliveries: dispatch. Only for accepted orders, never for a future day.
-- ---------------------------------------------------------------------------

-- The delivery, locked, if the signed-in owner may dispatch it now; otherwise an error.
create function public.dispatchable_delivery(p_delivery uuid)
returns public.deliveries
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_delivery public.deliveries;
begin
  select * into v_delivery from public.deliveries where id = p_delivery for update;
  if not found or not (select public.owns_vendor(v_delivery.vendor_id)) then
    raise exception 'No such delivery' using errcode = '42501';
  end if;
  if not exists (select 1 from public.orders where id = v_delivery.order_id and status = 'active') then
    raise exception 'This order is not active' using errcode = 'P0001';
  end if;
  if v_delivery.deliver_on > (now() at time zone 'America/Vancouver')::date then
    raise exception 'This meal is for a later day' using errcode = 'P0001';
  end if;
  return v_delivery;
end;
$$;

-- Out for delivery: who is delivering and when to expect it (Vancouver times on the delivery day).
create function public.dispatch_delivery(p_delivery uuid, p_courier text, p_eta_from time, p_eta_to time)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_delivery public.deliveries := public.dispatchable_delivery(p_delivery);
  v_courier text := nullif(trim(p_courier), '');
begin
  if v_delivery.status <> 'scheduled' then
    raise exception 'This meal has already been sent or closed' using errcode = 'P0001';
  end if;
  if v_courier is null or char_length(v_courier) > 60 then
    raise exception 'Say who is delivering' using errcode = 'P0001';
  end if;
  if p_eta_from is null or p_eta_to is null or p_eta_to <= p_eta_from then
    raise exception 'The arrival window must end after it starts' using errcode = 'P0001';
  end if;

  update public.deliveries
  set status = 'out_for_delivery',
      dispatched_at = now(),
      courier_name = v_courier,
      eta_from = (v_delivery.deliver_on + p_eta_from) at time zone 'America/Vancouver',
      eta_to = (v_delivery.deliver_on + p_eta_to) at time zone 'America/Vancouver'
  where id = p_delivery;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'dispatch_delivery', 'deliveries', p_delivery::text,
          jsonb_build_object('courier', v_courier, 'eta_from', p_eta_from, 'eta_to', p_eta_to));
end;
$$;

-- Marks the order completed once none of its meals is still to be delivered.
create function public.complete_order_if_done(p_order uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.orders set status = 'completed'
  where id = p_order and status = 'active'
    and not exists (select 1 from public.deliveries
                    where order_id = p_order and status in ('scheduled', 'out_for_delivery'));
$$;

-- Delivered, with an optional drop-off photo already uploaded to delivery-photos under the kitchen's folder.
create function public.mark_delivered(p_delivery uuid, p_photo_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_delivery public.deliveries := public.dispatchable_delivery(p_delivery);
begin
  if v_delivery.status not in ('scheduled', 'out_for_delivery') then
    raise exception 'This meal has already been closed' using errcode = 'P0001';
  end if;
  if p_photo_path is not null and not exists (
    select 1 from storage.objects
    where bucket_id = 'delivery-photos' and name = p_photo_path
      and (storage.foldername(name))[1] = v_delivery.vendor_id::text
  ) then
    raise exception 'Upload the photo first' using errcode = 'P0001';
  end if;

  update public.deliveries
  set status = 'delivered', delivered_at = now(), delivered_photo_path = p_photo_path
  where id = p_delivery;
  perform public.complete_order_if_done(v_delivery.order_id);
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'mark_delivered', 'deliveries', p_delivery::text,
          jsonb_build_object('photo', p_photo_path is not null));
end;
$$;

-- Failed, with a reason the customer and our team can read.
create function public.mark_delivery_failed(p_delivery uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_delivery public.deliveries := public.dispatchable_delivery(p_delivery);
  v_reason text := nullif(trim(p_reason), '');
begin
  if v_delivery.status not in ('scheduled', 'out_for_delivery') then
    raise exception 'This meal has already been closed' using errcode = 'P0001';
  end if;
  if v_reason is null or char_length(v_reason) not between 3 and 300 then
    raise exception 'Say what went wrong' using errcode = 'P0001';
  end if;

  update public.deliveries set status = 'failed', failure_reason = v_reason where id = p_delivery;
  perform public.complete_order_if_done(v_delivery.order_id);
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'mark_delivery_failed', 'deliveries', p_delivery::text,
          jsonb_build_object('reason', v_reason));
end;
$$;

revoke execute on function public.accept_order(uuid), public.decline_order(uuid, text),
  public.record_decline_refund(uuid, text), public.dispatchable_delivery(uuid),
  public.dispatch_delivery(uuid, text, time, time), public.complete_order_if_done(uuid),
  public.mark_delivered(uuid, text), public.mark_delivery_failed(uuid, text)
  from public, anon, authenticated;
grant execute on function public.accept_order(uuid), public.decline_order(uuid, text),
  public.dispatch_delivery(uuid, text, time, time), public.mark_delivered(uuid, text),
  public.mark_delivery_failed(uuid, text)
  to authenticated;
grant execute on function public.record_decline_refund(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Drop-off photos: private bucket, files under <vendor_id>/, read only through short-lived signed URLs.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('delivery-photos', 'delivery-photos', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic']);

create policy "Kitchen owners upload delivery photos into their own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'delivery-photos'
    and (select public.owns_vendor(((storage.foldername(name))[1])::uuid))
  );

create policy "Kitchen owners read their delivery photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'delivery-photos'
    and (select public.owns_vendor(((storage.foldername(name))[1])::uuid))
  );

-- Only an upload that never got attached to a delivery is removed (when marking delivered fails).
create policy "Kitchen owners delete unattached delivery photos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'delivery-photos'
    and (select public.owns_vendor(((storage.foldername(name))[1])::uuid))
    and not exists (select 1 from public.deliveries d where d.delivered_photo_path = name)
  );

create policy "Customers read the photo of their own delivery"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'delivery-photos'
    and exists (
      select 1 from public.deliveries d join public.orders o on o.id = d.order_id
      where d.delivered_photo_path = name and o.customer_id = (select auth.uid())
    )
  );

create policy "Admins read delivery photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'delivery-photos' and (select public.is_admin()));
