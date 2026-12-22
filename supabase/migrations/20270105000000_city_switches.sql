-- Reliability: turning cities on one at a time.
--
-- Browsing shows listed kitchens in every city, but ordering opens city by city. An admin turns ordering on or
-- off per city at /admin/cities (set_city_orders_open(), audited). Everyone can read which cities are open
-- (open_cities()), and checkout asks city_orders_open(city) before taking an order. Every city starts closed.

create table public.service_cities (
  city text primary key check (public.is_service_city(city)),
  orders_open boolean not null default false,
  opened_at timestamptz, -- when ordering was last turned on; null while closed
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  check (orders_open = (opened_at is not null))
);

comment on table public.service_cities is
  'One row per service city (is_service_city()). orders_open is changed only through set_city_orders_open().';

-- The same list as is_service_city() and src/lib/constants/cities.ts (a database test keeps them in step).
insert into public.service_cities (city)
select c from unnest(array[
  'vancouver', 'burnaby', 'surrey', 'richmond', 'coquitlam', 'port_coquitlam', 'port_moody',
  'new_westminster', 'delta', 'north_vancouver_city', 'north_vancouver_district',
  'west_vancouver', 'langley_city', 'langley_township', 'maple_ridge', 'pitt_meadows',
  'white_rock', 'ubc_uel', 'tsawwassen_first_nation', 'bowen_island', 'anmore', 'belcarra',
  'lions_bay', 'abbotsford', 'chilliwack', 'mission', 'hope', 'kent', 'harrison_hot_springs'
]) as c;

alter table public.service_cities enable row level security;

create policy "Admins read service cities"
  on public.service_cities for select to authenticated
  using ((select public.is_admin()));

-- No one writes the table directly: admins go through set_city_orders_open().
revoke all on public.service_cities from anon, authenticated;
grant select on public.service_cities to authenticated;
grant select on public.service_cities to service_role;

-- Admin switch for one city. Records who changed it in audit_log. Returns the city's new state.
create function public.set_city_orders_open(p_city text, p_open boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_before boolean;
begin
  if not public.is_admin() then
    raise exception 'Only admins can open or close cities' using errcode = '42501';
  end if;
  select orders_open into v_before from public.service_cities where city = p_city for update;
  if not found then
    raise exception 'Unknown city' using errcode = 'P0001';
  end if;
  if v_before is distinct from p_open then
    update public.service_cities
       set orders_open = p_open,
           opened_at = case when p_open then now() end,
           updated_at = now(),
           updated_by = v_uid
     where city = p_city;
    insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
    values (v_uid, case when p_open then 'open_city_orders' else 'close_city_orders' end, 'service_cities',
            p_city, jsonb_build_object('orders_open', p_open));
  end if;
  return p_open;
end;
$$;

-- Cities where ordering is open. Public: browse marks the others "Ordering opens soon".
create function public.open_cities()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select city from public.service_cities where orders_open order by city;
$$;

-- For checkout: may an order be delivered to this city now?
create function public.city_orders_open(p_city text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select orders_open from public.service_cities where city = p_city), false);
$$;

revoke execute on function public.set_city_orders_open(text, boolean) from public, anon;
revoke execute on function public.open_cities() from public;
revoke execute on function public.city_orders_open(text) from public;
grant execute on function public.set_city_orders_open(text, boolean) to authenticated;
grant execute on function public.open_cities() to anon, authenticated, service_role;
grant execute on function public.city_orders_open(text) to anon, authenticated, service_role;
