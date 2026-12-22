-- Cities admins add themselves (founder, 2026-12-22: "I should have option to add a city"). The built-in cities
-- stay in code (src/lib/constants/cities.ts, with their labels, neighbourhoods and map centres); a city an admin adds
-- lives only here, with its name, region and the health authority that issues food permits there.
-- service_cities becomes the one list: every table that stores a city now points at it with a foreign key, and
-- is_service_city() reads it.

alter table public.service_cities
  add column built_in boolean not null default false,
  add column label text check (label is null or char_length(label) between 2 and 60),
  add column region text check (region is null or region in ('metro_vancouver', 'fraser_valley')),
  add column health_authority text
    check (health_authority is null or health_authority in ('fraser', 'vch')),
  add column added_at timestamptz,
  add column added_by uuid;
update public.service_cities set built_in = true;
alter table public.service_cities
  add constraint service_cities_added_details
    check (built_in or (label is not null and region is not null and health_authority is not null));

-- Replace the fixed-list checks with foreign keys to the list.
alter table public.service_cities drop constraint service_cities_city_check;
alter table public.service_cities add constraint service_cities_city_format check (city ~ '^[a-z][a-z0-9_]{1,39}$');

alter table public.waitlist_students drop constraint waitlist_students_city_check,
  add constraint waitlist_students_city_fkey foreign key (city) references public.service_cities (city);
alter table public.waitlist_vendors drop constraint waitlist_vendors_city_check,
  add constraint waitlist_vendors_city_fkey foreign key (city) references public.service_cities (city);
alter table public.vendors drop constraint vendors_base_city_check,
  add constraint vendors_base_city_fkey foreign key (base_city) references public.service_cities (city);
alter table public.vendor_zones drop constraint vendor_zones_city_check,
  add constraint vendor_zones_city_fkey foreign key (city) references public.service_cities (city);
alter table public.orders drop constraint orders_delivery_city_check,
  add constraint orders_delivery_city_fkey foreign key (delivery_city) references public.service_cities (city);
alter table public.catering_requests drop constraint catering_requests_city_check,
  add constraint catering_requests_city_fkey foreign key (city) references public.service_cities (city);

create index waitlist_students_city_idx on public.waitlist_students (city);
create index waitlist_vendors_city_idx on public.waitlist_vendors (city);
create index vendors_base_city_idx on public.vendors (base_city);
create index vendor_zones_city_idx on public.vendor_zones (city);
create index orders_delivery_city_idx on public.orders (delivery_city);

create or replace function public.is_service_city(p_city text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.service_cities where city = p_city);
$$;

-- Every city, built-in and added, for forms, browse and city pages. Labels of built-in cities come from code.
create function public.service_city_list()
returns table (city text, built_in boolean, label text, region text, health_authority text, orders_open boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.city, c.built_in, c.label, c.region, c.health_authority, c.orders_open
  from public.service_cities c
  order by c.city;
$$;
revoke execute on function public.service_city_list() from public;
grant execute on function public.service_city_list() to anon, authenticated, service_role;

-- An admin adds a city by its name; the stored value is made from the name ("Squamish" -> squamish). Audited.
-- Ordering there starts closed, as for every city.
create function public.add_service_city(p_label text, p_region text, p_health_authority text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_label text := btrim(regexp_replace(coalesce(p_label, ''), '\s+', ' ', 'g'));
  v_city text;
begin
  if not public.is_admin() then
    raise exception 'Only admins can add cities.' using errcode = '42501';
  end if;
  if char_length(v_label) not between 2 and 60 then
    raise exception 'Enter the city''s name (2 to 60 characters).' using errcode = '22023';
  end if;
  v_city := btrim(regexp_replace(lower(v_label), '[^a-z0-9]+', '_', 'g'), '_');
  if v_city !~ '^[a-z][a-z0-9_]{1,39}$' then
    raise exception 'Use a name that starts with a letter, like "Squamish".' using errcode = '22023';
  end if;
  if exists (select 1 from public.service_cities where city = v_city) then
    raise exception '% is already on the list.', v_label using errcode = '23505';
  end if;
  insert into public.service_cities (city, built_in, label, region, health_authority, added_at, added_by)
  values (v_city, false, v_label, p_region, p_health_authority, now(), v_uid);
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (v_uid, 'add_service_city', 'service_cities', v_city,
          jsonb_build_object('city', v_city, 'label', v_label, 'region', p_region,
                             'health_authority', p_health_authority));
  return v_city;
end;
$$;
revoke execute on function public.add_service_city(text, text, text) from public, anon;
grant execute on function public.add_service_city(text, text, text) to authenticated;
