-- Phase 1: roles, waitlists, rate limiting and audit log.
--
-- Security model
--   * RLS is enabled on every table.
--   * Public form submissions are written by the Next.js server with the
--     service-role key, AFTER validation, honeypot and rate-limit checks.
--     The anon role has no access to any table here, so the public anon key
--     cannot be used to bypass those checks.
--   * Admins read data through their own session (anon key + JWT); RLS
--     policies grant read access only when profiles.role = 'admin'.
--   * Roles are changed only with SQL run by the founder (see README).

-- ---------------------------------------------------------------------------
-- Roles and profiles
-- ---------------------------------------------------------------------------

create type public.app_role as enum ('customer', 'vendor', 'admin');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'One row per auth user. role is never writable by the user.';

alter table public.profiles enable row level security;

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- True when the current JWT belongs to an admin. SECURITY DEFINER so it can
-- read profiles without recursing through profiles' own RLS policies.
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create policy "Users read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "Admins read all profiles"
  on public.profiles for select to authenticated
  using ((select public.is_admin()));

-- No insert/update/delete policies: profiles are created by the trigger and
-- roles are changed by the founder with SQL.
revoke all on public.profiles from anon;
revoke insert, update, delete on public.profiles from authenticated;

-- ---------------------------------------------------------------------------
-- Student waitlist
-- ---------------------------------------------------------------------------

create table public.waitlist_students (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) <= 254),
  first_name text check (char_length(first_name) <= 80),
  -- Privacy by design: only the forward sortation area (first 3 characters of
  -- the postal code) is stored. That is enough to measure demand per area.
  postal_prefix text check (postal_prefix ~ '^[A-Z][0-9][A-Z]$'),
  campus text check (char_length(campus) <= 80),
  diet text not null default 'no_preference'
    check (diet in ('veg', 'non_veg', 'jain', 'halal', 'no_preference')),
  cuisines text[] not null default '{}'
    check (cuisines <@ array['punjabi', 'gujarati', 'south_indian', 'north_indian', 'jain', 'other']),
  budget_range text
    check (budget_range in ('under_200', '200_300', '300_400', '400_500', '500_plus')),
  preferred_start date,
  phone text check (phone ~ '^\+1[0-9]{10}$'),
  -- CASL: express consent, with proof (exact wording, version and time).
  consent_email boolean not null default false,
  consent_text text,
  consent_version text,
  consent_at timestamptz,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint student_area_required check (postal_prefix is not null or campus is not null),
  constraint student_consent_proof check (
    not consent_email
    or (consent_text is not null and consent_version is not null and consent_at is not null)
  )
);

comment on table public.waitlist_students is 'Phase 1 student demand sign-ups. Written only by the server (service role).';

create unique index waitlist_students_email_key
  on public.waitlist_students (lower(email)) where deleted_at is null;
create index waitlist_students_postal_prefix_idx on public.waitlist_students (postal_prefix);
create index waitlist_students_campus_idx on public.waitlist_students (campus);

alter table public.waitlist_students enable row level security;

create policy "Admins read student waitlist"
  on public.waitlist_students for select to authenticated
  using ((select public.is_admin()));

revoke all on public.waitlist_students from anon;
revoke insert, update, delete on public.waitlist_students from authenticated;

-- ---------------------------------------------------------------------------
-- Vendor interest
-- ---------------------------------------------------------------------------

create table public.waitlist_vendors (
  id uuid primary key default gen_random_uuid(),
  business_name text not null check (char_length(business_name) between 1 and 120),
  contact_name text not null check (char_length(contact_name) between 1 and 80),
  email text not null check (char_length(email) <= 254),
  phone text not null check (phone ~ '^\+1[0-9]{10}$'),
  cuisines text[] not null default '{}'
    check (cuisines <@ array['punjabi', 'gujarati', 'south_indian', 'north_indian', 'jain', 'other']),
  -- Postal code prefixes (e.g. V3W) or city names, as typed by the vendor.
  delivery_areas text[] not null default '{}' check (cardinality(delivery_areas) <= 30),
  permit_status text not null check (permit_status in ('yes', 'in_progress', 'no')),
  permit_authority text
    check (permit_authority in ('fraser_health', 'vancouver_coastal_health', 'other', 'not_sure')),
  already_delivers boolean not null,
  daily_capacity integer check (daily_capacity between 1 and 5000),
  consent_email boolean not null default false,
  consent_text text,
  consent_version text,
  consent_at timestamptz,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint vendor_consent_proof check (
    not consent_email
    or (consent_text is not null and consent_version is not null and consent_at is not null)
  )
);

comment on table public.waitlist_vendors is 'Phase 1 vendor interest. Self-reported; permits are NOT verified at this stage.';

create unique index waitlist_vendors_email_key
  on public.waitlist_vendors (lower(email)) where deleted_at is null;

alter table public.waitlist_vendors enable row level security;

create policy "Admins read vendor interest"
  on public.waitlist_vendors for select to authenticated
  using ((select public.is_admin()));

revoke all on public.waitlist_vendors from anon;
revoke insert, update, delete on public.waitlist_vendors from authenticated;

-- ---------------------------------------------------------------------------
-- Demand summaries for the admin dashboard.
-- security_invoker = on makes the views run with the caller's rights, so the
-- RLS policies above still apply (non-admins see nothing).
-- ---------------------------------------------------------------------------

create view public.student_demand_by_postal_prefix with (security_invoker = on) as
  select postal_prefix, count(*)::int as students
  from public.waitlist_students
  where deleted_at is null and postal_prefix is not null
  group by postal_prefix;

create view public.student_demand_by_campus with (security_invoker = on) as
  select campus, count(*)::int as students
  from public.waitlist_students
  where deleted_at is null and campus is not null
  group by campus;

create view public.student_demand_by_diet with (security_invoker = on) as
  select diet, count(*)::int as students
  from public.waitlist_students
  where deleted_at is null
  group by diet;

create view public.student_demand_by_cuisine with (security_invoker = on) as
  select cuisine, count(*)::int as students
  from public.waitlist_students, unnest(cuisines) as cuisine
  where deleted_at is null
  group by cuisine;

revoke all on
  public.student_demand_by_postal_prefix,
  public.student_demand_by_campus,
  public.student_demand_by_diet,
  public.student_demand_by_cuisine
from anon;

-- ---------------------------------------------------------------------------
-- Rate limiting for public forms (fixed window, keyed by a salted IP hash).
-- ---------------------------------------------------------------------------

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);

alter table public.rate_limits enable row level security;
-- No policies: only the security-definer function below touches this table.
revoke all on public.rate_limits from anon, authenticated;

-- Records one hit and returns true when the caller is still within the limit.
create function public.hit_rate_limit(p_key text, p_max integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz :=
    to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits integer;
begin
  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning hits into v_hits;

  -- Opportunistic clean-up of old windows.
  delete from public.rate_limits where window_start < now() - interval '1 day';

  return v_hits <= p_max;
end;
$$;

revoke execute on function public.hit_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, integer, integer) to service_role;

-- ---------------------------------------------------------------------------
-- Audit log (append-only) for admin actions.
-- ---------------------------------------------------------------------------

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (char_length(action) <= 100),
  target_table text,
  target_id text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index audit_log_created_at_idx on public.audit_log (created_at desc);

alter table public.audit_log enable row level security;

create policy "Admins read the audit log"
  on public.audit_log for select to authenticated
  using ((select public.is_admin()));

create policy "Admins append their own audit entries"
  on public.audit_log for insert to authenticated
  with check ((select public.is_admin()) and actor_id = (select auth.uid()));

revoke all on public.audit_log from anon;
revoke update, delete, truncate on public.audit_log from authenticated;
