-- Holidays skipped automatically, when there is no room: top_up_meals() raises when the kitchen has no free day
-- for a moved meal in the coming weeks, which made closing a date fail for a busy kitchen. Closing a date now
-- always works: such a meal is still skipped and stays owed to the customer (meals_owed()), so cancelling refunds
-- it, and it is added back the next time the order is topped up (another skip, or resuming a pause).

create or replace function public.skip_meals_on_closed_date()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  d record;
  v_last date;
  v_moved boolean;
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
    v_moved := true;
    begin
      perform public.top_up_meals(d.order_id, greatest(v_last, new.closed_on) + 1);
    exception when sqlstate 'P0001' then
      v_moved := false; -- no room yet: the meal stays owed
    end;
    insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
    values ((select auth.uid()), 'order.meal_skipped_kitchen_closed', 'deliveries', d.id::text,
            jsonb_build_object('order_id', d.order_id, 'closed_on', new.closed_on, 'moved', v_moved));
  end loop;
  return new;
end;
$$;

revoke execute on function public.skip_meals_on_closed_date() from public, anon, authenticated;
