-- City search (founder, 2026-12-29): customers type their town or neighbourhood. A place on our list picks its city
-- (src/lib/geo/places.ts); the town is kept too, so the kitchens page can show the nearest kitchens that deliver
-- there. A town outside the cities we list (or outside our area) is kept with no city, and admins see those towns on
-- the demand page, so we know where people are asking from.

alter table public.waitlist_students
  add column town text check (town is null or char_length(town) between 2 and 60);

alter table public.waitlist_students drop constraint student_area_required;
alter table public.waitlist_students add constraint student_area_required
  check (city is not null or postal_prefix is not null or campus is not null or town is not null);

-- The server updates a signed-in customer's own row (joinCustomerWaitlist): the town now too.
grant update (town) on public.waitlist_students to service_role;

comment on column public.waitlist_students.town is
  'The town or neighbourhood the customer typed. With city null, a place outside the cities we serve.';
