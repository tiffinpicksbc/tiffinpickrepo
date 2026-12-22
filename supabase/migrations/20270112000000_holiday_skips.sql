-- Holidays skipped automatically (founder, 2026-12-22). When a kitchen closes a date (a holiday or day off), every
-- meal already booked on it is skipped and added again at the end of that customer's plan, on the kitchen's next
-- open delivery day (top_up_meals(), which already avoids closed dates, full days and the change cutoff). Until
-- now closing a date only stopped new bookings. Reopening the date does not move meals back.

alter table public.deliveries
  add column kitchen_closed boolean not null default false;

comment on column public.deliveries.kitchen_closed is
  'Skipped because the kitchen closed that day; the meal was added again at the end of the plan.';

create function public.skip_meals_on_closed_date()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  d record;
  v_last date;
begin
  for d in
    select dl.id, dl.order_id
    from public.deliveries dl
    join public.orders o on o.id = dl.order_id
    where dl.vendor_id = new.vendor_id and dl.deliver_on = new.closed_on and dl.status = 'scheduled'
      and o.status in ('awaiting_kitchen', 'active')
    order by dl.order_id
    for update of dl
  loop
    update public.deliveries set status = 'skipped', kitchen_closed = true, updated_at = now() where id = d.id;
    select max(deliver_on) into v_last from public.deliveries where order_id = d.order_id;
    perform public.top_up_meals(d.order_id, greatest(v_last, new.closed_on) + 1);
    insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
    values ((select auth.uid()), 'order.meal_skipped_kitchen_closed', 'deliveries', d.id::text,
            jsonb_build_object('order_id', d.order_id, 'closed_on', new.closed_on));
  end loop;
  return new;
end;
$$;

revoke execute on function public.skip_meals_on_closed_date() from public, anon, authenticated;

create trigger vendor_closed_dates_skip_meals
  after insert on public.vendor_closed_dates
  for each row execute function public.skip_meals_on_closed_date();
