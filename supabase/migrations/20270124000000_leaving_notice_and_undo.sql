-- Leaving needs notice, and admins can undo it (founder, 2026-12-22). A kitchen's last delivery day must be at
-- least platform_settings.leaving_notice_days (7) days away. An admin can cancel a kitchen's leaving: the kitchen
-- is listed again (if it still meets the listing rules) and can schedule meals past the old day. Meals already
-- cancelled and refunded stay so; customers order again if they want to.

alter table public.platform_settings
  add column leaving_notice_days smallint not null default 7 check (leaving_notice_days between 0 and 60);

create or replace function public.leave_tiffin_picks(p_last_day date, p_reason text default null)
returns table (order_id uuid, refund_cents integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.vendors;
  o public.orders;
  v_kept integer;
  v_cancelled integer;
  v_refund integer;
  v_notice smallint;
begin
  select * into v from public.vendors
  where owner_id = (select auth.uid()) and deleted_at is null for update;
  if not found then
    raise exception 'Kitchen not found' using errcode = 'P0002';
  end if;
  if v.leaving_on is not null then
    raise exception 'Your kitchen is already leaving Tiffin Picks.' using errcode = 'P0001';
  end if;
  if v.status not in ('approved', 'suspended') then
    raise exception 'Only a kitchen that has been approved can leave. Email hello@tiffinpicks.ca to close it.'
      using errcode = 'P0001';
  end if;
  select leaving_notice_days into v_notice from public.platform_settings;
  if p_last_day is null or p_last_day > public.vancouver_today() + 60 then
    raise exception 'Pick a last delivery day within the next 60 days.' using errcode = 'P0001';
  end if;
  if p_last_day < public.vancouver_today() + v_notice then
    raise exception 'Please give at least % days'' notice: pick % or later.', v_notice,
      to_char(public.vancouver_today() + v_notice, 'FMMonth FMDD') using errcode = 'P0001';
  end if;

  update public.vendors
  set leaving_on = p_last_day, leaving_requested_at = now(), offers_catering = false,
      leaving_reason = nullif(trim(p_reason), ''), updated_at = now()
  where id = v.id;
  update public.catering_quotes set status = 'withdrawn' where vendor_id = v.id and status = 'sent';
  update public.kitchen_waitlist set left_at = now() where vendor_id = v.id and left_at is null;

  for o in
    select * from public.orders
    where vendor_id = v.id and status in ('awaiting_kitchen', 'active', 'paused') and paid_at is not null
    for update
  loop
    update public.deliveries set status = 'cancelled', updated_at = now()
    where deliveries.order_id = o.id and status in ('scheduled', 'skipped') and deliver_on > p_last_day;
    select count(*)::integer into v_kept from public.deliveries d
    where d.order_id = o.id and d.status in ('scheduled', 'out_for_delivery', 'delivered', 'failed');
    v_cancelled := greatest(0, o.meals - v_kept);
    v_refund := least(
      case when v_kept = 0 then o.total_cents else (v_cancelled::numeric * o.total_cents / o.meals)::integer end,
      o.total_cents - o.refunded_cents);
    update public.orders
    set exit_cancelled_meals = v_cancelled, exit_refund_cents = greatest(0, v_refund), updated_at = now(),
        status = case when v_kept = 0 then 'cancelled'::public.order_status
                      when o.status = 'paused' then 'active'::public.order_status
                      else o.status end,
        cancelled_at = case when v_kept = 0 then now() else cancelled_at end
    where id = o.id;
    perform public.complete_order_if_done(o.id);
    order_id := o.id;
    refund_cents := greatest(0, v_refund);
    return next;
  end loop;

  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'vendor.leaving', 'vendors', v.id::text,
          jsonb_build_object('last_day', p_last_day));
end;
$$;

create function public.admin_cancel_kitchen_leaving(p_vendor uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_last date;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  select leaving_on into v_last from public.vendors where id = p_vendor for update;
  if not found then
    raise exception 'Kitchen not found' using errcode = 'P0002';
  end if;
  if v_last is null then
    raise exception 'This kitchen is not leaving.' using errcode = 'P0001';
  end if;
  update public.vendors
  set leaving_on = null, leaving_requested_at = null, leaving_reason = null, updated_at = now()
  where id = p_vendor;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), 'vendor.leaving_cancelled', 'vendors', p_vendor::text,
          jsonb_build_object('last_day', v_last));
end;
$$;
revoke execute on function public.admin_cancel_kitchen_leaving(uuid) from public, anon;
grant execute on function public.admin_cancel_kitchen_leaving(uuid) to authenticated;
