-- Cities and shorter sign-up forms.
--
-- People now pick their city from a list (src/lib/constants/cities.ts) instead of typing a postal code,
-- and the forms ask for less. Older rows keep the columns they were saved with, so every change here is
-- additive or relaxes a constraint.

-- One list of service-area cities, shared by both waitlists. Mirrors CITIES in cities.ts.
create function public.is_service_city(p_city text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_city in (
    'vancouver', 'burnaby', 'surrey', 'richmond', 'coquitlam', 'port_coquitlam', 'port_moody',
    'new_westminster', 'delta', 'north_vancouver_city', 'north_vancouver_district',
    'west_vancouver', 'langley_city', 'langley_township', 'maple_ridge', 'pitt_meadows',
    'white_rock', 'ubc_uel', 'tsawwassen_first_nation', 'bowen_island', 'anmore', 'belcarra',
    'lions_bay', 'abbotsford', 'chilliwack', 'mission', 'hope', 'kent', 'harrison_hot_springs'
  );
$$;

-- Customers ------------------------------------------------------------------

alter table public.waitlist_students
  add column city text check (public.is_service_city(city));

alter table public.waitlist_students drop constraint student_area_required;
alter table public.waitlist_students add constraint student_area_required
  check (city is not null or postal_prefix is not null or campus is not null);

-- Kitchens -------------------------------------------------------------------

alter table public.waitlist_vendors
  add column city text check (public.is_service_city(city));

-- The short kitchen form asks for a name and, optionally, a kitchen name; it no longer asks whether the
-- kitchen delivers today. Existing length checks still apply when a value is given.
alter table public.waitlist_vendors alter column business_name drop not null;
alter table public.waitlist_vendors alter column already_delivers drop not null;

-- Demand summaries -----------------------------------------------------------

-- Postal prefixes and cuisines are no longer collected.
drop view public.student_demand_by_postal_prefix;
drop view public.student_demand_by_cuisine;

create view public.student_demand_by_city with (security_invoker = on) as
  select city, count(*)::int as students
  from public.waitlist_students
  where deleted_at is null and city is not null
  group by city;

revoke all on public.student_demand_by_city from anon;
