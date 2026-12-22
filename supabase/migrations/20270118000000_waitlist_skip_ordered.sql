-- Waitlist openings: a customer who has ordered from the kitchen since joining its waitlist (an order that is
-- paid, or still in checkout) is not emailed that the kitchen has room; their place is closed instead, so it does
-- not count as waiting. Otherwise as before (20270114000000_kitchen_waitlist).

-- Whether the customer has ordered from that kitchen since joining its waitlist.
create function public.waitlist_place_ordered(p_place uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.kitchen_waitlist w
    join public.orders o on o.customer_id = w.customer_id and o.vendor_id = w.vendor_id
    where w.id = p_place and o.created_at >= w.created_at
      and o.status in ('pending_payment', 'awaiting_kitchen', 'active', 'paused')
  );
$$;
revoke execute on function public.waitlist_place_ordered(uuid) from public, anon, authenticated;
grant execute on function public.waitlist_place_ordered(uuid) to service_role;

create or replace function public.waitlist_openings()
returns table (
  waitlist_id uuid, customer_email text, kitchen_name text, kitchen_slug text, plan_id uuid, plan_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  with open_plans as (
    select p.id as plan_id
    from public.plans p
    where p.active and p.deleted_at is null
      and exists (select 1 from public.kitchen_waitlist w
                  where w.plan_id = p.id and w.notified_at is null and w.left_at is null)
      and coalesce((public.checkout_preview(p.id, public.vancouver_today())->>'can_schedule')::boolean, false)
  ),
  ranked as (
    select w.*, row_number() over (partition by w.vendor_id order by w.created_at) as n
    from public.kitchen_waitlist w
    join open_plans op on op.plan_id = w.plan_id
    where w.notified_at is null and w.left_at is null
      and not public.waitlist_place_ordered(w.id)
  )
  select r.id, u.email::text, v.business_name, v.slug, p.id, p.name
  from ranked r
  join auth.users u on u.id = r.customer_id
  join public.vendors v on v.id = r.vendor_id
  join public.plans p on p.id = r.plan_id
  where r.n <= 5 and u.email is not null
  order by r.created_at;
$$;

-- Closing a place once its customer orders: done when the order is placed.
create function public.close_waitlist_place_on_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.kitchen_waitlist set left_at = now()
  where customer_id = new.customer_id and vendor_id = new.vendor_id
    and notified_at is null and left_at is null;
  return new;
end;
$$;
revoke execute on function public.close_waitlist_place_on_order() from public, anon, authenticated;

create trigger orders_close_waitlist_place
  after insert on public.orders
  for each row execute function public.close_waitlist_place_on_order();
