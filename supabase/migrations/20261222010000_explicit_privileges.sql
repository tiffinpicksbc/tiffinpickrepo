-- Explicit table privileges.
--
-- The hosted project does not grant anon, authenticated or service_role any access to new tables in
-- `public` (local Supabase did, which hid the problem). So every grant is spelled out here, after
-- clearing whatever a project happened to grant by default. RLS policies still decide which rows a
-- role can see; these grants decide which statements it may run at all.

revoke all on all tables in schema public from anon, authenticated, service_role;

-- New tables start with no access anywhere, matching the hosted project. Every future migration
-- must grant what it needs (and the RLS tests fail locally if it does not).
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;

-- Signed-in users: read their own profile (admins read all, per RLS) and, as admins, the waitlists,
-- demand summaries and audit log. Admins append audit entries for CSV exports.
grant select on public.profiles to authenticated;
grant select on public.waitlist_students, public.waitlist_vendors to authenticated;
grant select on
  public.student_demand_by_city,
  public.student_demand_by_campus,
  public.student_demand_by_diet
to authenticated;
grant select, insert on public.audit_log to authenticated;

-- Server (service role): validated public sign-ups only. Rate limiting goes through
-- hit_rate_limit(), a SECURITY DEFINER function, so rate_limits needs no grant.
grant select, insert on public.waitlist_students, public.waitlist_vendors to service_role;

-- The city check runs as whoever inserts.
revoke execute on function public.is_service_city(text) from public, anon, authenticated;
grant execute on function public.is_service_city(text) to service_role;
