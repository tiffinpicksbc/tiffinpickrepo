-- Phase 2, milestone 1a: platform settings and kitchens, with commission and payout terms.
--
-- The commission rate is never hard-coded: the default lives in platform_settings (15% to start) and an
-- admin can override it per kitchen. Payout schedules work the same way. Kitchen sign-up comes in a later
-- migration; this one creates the table it will write to.

-- ---------------------------------------------------------------------------
-- Platform settings: exactly one row.
-- ---------------------------------------------------------------------------

create type public.payout_frequency as enum ('weekly', 'biweekly', 'monthly');

create table public.platform_settings (
  id boolean primary key default true check (id),
  -- Basis points: 1500 = 15%. Capped at 50% so a typo cannot take a kitchen's whole order.
  default_commission_bps integer not null default 1500 check (default_commission_bps between 0 and 5000),
  default_payout_frequency public.payout_frequency not null default 'weekly',
  -- ISO weekday the payout run happens on: 1 = Monday.
  default_payout_weekday smallint not null default 1 check (default_payout_weekday between 1 and 7),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

comment on table public.platform_settings is
  'Single row of marketplace settings. Defaults for commission and payouts; kitchens can override them.';

insert into public.platform_settings default values;

alter table public.platform_settings enable row level security;

create policy "Admins read platform settings"
  on public.platform_settings for select to authenticated
  using ((select public.is_admin()));

create policy "Admins update platform settings"
  on public.platform_settings for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()) and updated_by = (select auth.uid()));

grant select on public.platform_settings to authenticated, service_role;
grant update (default_commission_bps, default_payout_frequency, default_payout_weekday, updated_at, updated_by)
  on public.platform_settings to authenticated;

-- ---------------------------------------------------------------------------
-- Kitchens (vendors).
-- ---------------------------------------------------------------------------

create type public.vendor_status as enum ('draft', 'submitted', 'approved', 'rejected', 'suspended', 'removed');

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users (id) on delete restrict,
  business_name text not null check (char_length(business_name) between 2 and 80),
  base_city text not null check (public.is_service_city(base_city)),
  phone text not null check (phone ~ '^\+1[2-9][0-9]{9}$'),
  status public.vendor_status not null default 'draft',
  -- Per-kitchen terms set by an admin. Null means "use the platform default".
  commission_bps integer check (commission_bps between 0 and 5000),
  payout_frequency public.payout_frequency,
  payout_weekday smallint check (payout_weekday between 1 and 7),
  terms_note text check (char_length(terms_note) <= 300), -- why the terms differ, for other admins
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on column public.vendors.commission_bps is
  'Admin override of platform_settings.default_commission_bps for this kitchen; null = default.';

-- Signed-in admins update kitchens, and Postgres re-checks base_city on every update, so they need to run
-- the check. It only compares a city name against the list.
grant execute on function public.is_service_city(text) to authenticated;

alter table public.vendors enable row level security;

create policy "Kitchen owners read their own kitchen"
  on public.vendors for select to authenticated
  using (owner_id = (select auth.uid()));

create policy "Admins read all kitchens"
  on public.vendors for select to authenticated
  using ((select public.is_admin()));

create policy "Admins update kitchens"
  on public.vendors for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

grant select on public.vendors to authenticated;
grant select, insert, update on public.vendors to service_role;
-- Only the terms columns are writable from the app, and only admins pass the policy above.
grant update (commission_bps, payout_frequency, payout_weekday, terms_note, updated_at)
  on public.vendors to authenticated;

-- Commercial terms (commission, payouts, status) stay admin-only even when kitchens later get update rights
-- on their own profile columns: column grants apply to every signed-in user, so this trigger is the guard.
create function public.guard_vendor_admin_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.role()) = 'authenticated' and not (select public.is_admin()) and (
    new.commission_bps is distinct from old.commission_bps
    or new.payout_frequency is distinct from old.payout_frequency
    or new.payout_weekday is distinct from old.payout_weekday
    or new.terms_note is distinct from old.terms_note
    or new.status is distinct from old.status
  ) then
    raise exception 'Only admins can change a kitchen''s status or terms' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger vendors_guard_admin_columns
  before update on public.vendors
  for each row execute function public.guard_vendor_admin_columns();

-- The terms that apply to a kitchen right now, defaults filled in. Readable by the kitchen's owner and
-- admins. SECURITY DEFINER so kitchens can see their rate without reading platform_settings itself.
create function public.vendor_terms(p_vendor uuid)
returns table (
  commission_bps integer,
  commission_is_default boolean,
  payout_frequency public.payout_frequency,
  payout_weekday smallint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(v.commission_bps, s.default_commission_bps),
    v.commission_bps is null,
    coalesce(v.payout_frequency, s.default_payout_frequency),
    coalesce(v.payout_weekday, s.default_payout_weekday)
  from public.vendors v
  cross join public.platform_settings s
  where v.id = p_vendor
    and (v.owner_id = (select auth.uid()) or (select public.is_admin()) or (select auth.role()) = 'service_role');
$$;

revoke execute on function public.vendor_terms(uuid) from public, anon;
grant execute on function public.vendor_terms(uuid) to authenticated, service_role;
revoke execute on function public.guard_vendor_admin_columns() from public, anon, authenticated;
