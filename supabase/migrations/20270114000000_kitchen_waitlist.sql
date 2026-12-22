-- Capacity limits with a waitlist (founder, 2026-12-22). When a kitchen is full for a plan (checkout_preview()
-- cannot schedule every meal), a signed-in customer can join that kitchen's waitlist for the plan. The daily
-- `waitlist-openings` job emails waiting customers, oldest first and at most 5 per kitchen a day, once the plan
-- can be scheduled again (the kitchen raised its capacity, or meals were cancelled or skipped). Each entry is
-- emailed once; ordering is first come, first served. Kitchens see how many are waiting, never who.

create table public.kitchen_waitlist (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  plan_id uuid not null references public.plans (id) on delete cascade,
  customer_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  notified_at timestamptz,
  left_at timestamptz
);
-- One open place per customer and kitchen.
create unique index kitchen_waitlist_open_idx on public.kitchen_waitlist (vendor_id, customer_id)
  where notified_at is null and left_at is null;
create index kitchen_waitlist_waiting_idx on public.kitchen_waitlist (vendor_id, created_at)
  where notified_at is null and left_at is null;

alter table public.kitchen_waitlist enable row level security;
create policy "Customers read their waitlist places" on public.kitchen_waitlist for select to authenticated
  using (customer_id = (select auth.uid()));
create policy "Admins read kitchen waitlists" on public.kitchen_waitlist for select to authenticated
  using ((select public.is_admin()));
grant select on public.kitchen_waitlist to authenticated;
grant select, update on public.kitchen_waitlist to service_role;

-- Customer: join the waitlist for a plan the kitchen is full for. Returns the place's id.
create function public.join_kitchen_waitlist(p_plan uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_plan public.plans;
  v_vendor public.vendors;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select * into v_plan from public.plans where id = p_plan and active and deleted_at is null;
  if not found then
    raise exception 'This plan is no longer available.' using errcode = 'P0001';
  end if;
  select * into v_vendor from public.vendors where id = v_plan.vendor_id;
  if not public.vendor_is_listed(v_vendor) then
    raise exception 'This kitchen is not taking orders right now.' using errcode = 'P0001';
  end if;
  if v_vendor.owner_id = v_uid then
    raise exception 'You cannot order from your own kitchen.' using errcode = 'P0001';
  end if;
  select id into v_id from public.kitchen_waitlist
  where vendor_id = v_vendor.id and customer_id = v_uid and notified_at is null and left_at is null;
  if found then
    update public.kitchen_waitlist set plan_id = v_plan.id where id = v_id;
    return v_id;
  end if;
  if coalesce((public.checkout_preview(v_plan.id, public.vancouver_today())->>'can_schedule')::boolean, false) then
    raise exception 'This kitchen has room for this plan now, so you can order it.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.kitchen_waitlist
      where customer_id = v_uid and notified_at is null and left_at is null) >= 10 then
    raise exception 'You are on 10 waitlists already. Leave one to join another.' using errcode = 'P0001';
  end if;
  insert into public.kitchen_waitlist (vendor_id, plan_id, customer_id)
  values (v_vendor.id, v_plan.id, v_uid)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.join_kitchen_waitlist(uuid) from public, anon;
grant execute on function public.join_kitchen_waitlist(uuid) to authenticated;

-- Customer: leave a kitchen's waitlist.
create function public.leave_kitchen_waitlist(p_vendor uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.kitchen_waitlist set left_at = now()
  where vendor_id = p_vendor and customer_id = (select auth.uid()) and notified_at is null and left_at is null;
$$;
revoke execute on function public.leave_kitchen_waitlist(uuid) from public, anon;
grant execute on function public.leave_kitchen_waitlist(uuid) to authenticated;

-- Owner or admin: how many customers are waiting for the kitchen (a count, never who).
create function public.kitchen_waitlist_count(p_vendor uuid)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.owns_vendor(p_vendor) or public.is_admin()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return (select count(*) from public.kitchen_waitlist
          where vendor_id = p_vendor and notified_at is null and left_at is null);
end;
$$;
revoke execute on function public.kitchen_waitlist_count(uuid) from public, anon;
grant execute on function public.kitchen_waitlist_count(uuid) to authenticated;

-- Server: waiting places whose plan can be scheduled again, oldest first, at most 5 per kitchen.
create function public.waitlist_openings()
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
  )
  select r.id, u.email::text, v.business_name, v.slug, p.id, p.name
  from ranked r
  join auth.users u on u.id = r.customer_id
  join public.vendors v on v.id = r.vendor_id
  join public.plans p on p.id = r.plan_id
  where r.n <= 5 and u.email is not null
  order by r.created_at;
$$;
revoke execute on function public.waitlist_openings() from public, anon, authenticated;
grant execute on function public.waitlist_openings() to service_role;
