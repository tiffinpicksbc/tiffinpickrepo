-- "Use my location" for cities admins add (founder's list of what was left, 2026-12-25). Built-in cities keep their
-- centres in code (lib/constants/city-centres.ts); an added city gets one map centre here, looked up by the server on
-- the BC government's geocoder when an admin adds it (or with "Find on the map" on /admin/cities). Browsers match the
-- visitor's position against it themselves: the position is never sent to us.

alter table public.service_cities
  add column centre_lat double precision,
  add column centre_lng double precision,
  add constraint service_cities_centre_check check (
    (centre_lat is null and centre_lng is null)
    or (centre_lat between 48.9 and 49.9 and centre_lng between -123.8 and -121.0)
  );

drop function public.service_city_list();
create function public.service_city_list()
returns table (
  city text, built_in boolean, label text, region text, health_authority text, orders_open boolean,
  centre_lat double precision, centre_lng double precision
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.city, c.built_in, c.label, c.region, c.health_authority, c.orders_open, c.centre_lat, c.centre_lng
  from public.service_cities c
  order by c.city;
$$;
revoke execute on function public.service_city_list() from public;
grant execute on function public.service_city_list() to anon, authenticated, service_role;

-- Admins only, added cities only (built-in centres live in code), audited.
create function public.set_city_centre(p_city text, p_lat double precision, p_lng double precision)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not public.is_admin() then
    raise exception 'Only admins can change cities.' using errcode = '42501';
  end if;
  update public.service_cities set centre_lat = p_lat, centre_lng = p_lng
  where city = p_city and not built_in;
  if not found then
    raise exception 'That is not a city an admin added.' using errcode = '22023';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (v_uid, 'set_city_centre', 'service_cities', p_city,
          jsonb_build_object('lat', p_lat, 'lng', p_lng));
end;
$$;
revoke execute on function public.set_city_centre(text, double precision, double precision) from public, anon;
grant execute on function public.set_city_centre(text, double precision, double precision) to authenticated;
