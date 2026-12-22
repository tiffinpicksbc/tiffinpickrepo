-- Phase 2, milestone 2: menus, plans and delivery settings, managed by each kitchen in its portal.
-- Customers will read these for live kitchens in milestone 3 (browse); until then only the kitchen's owner and
-- admins can see them.

-- Mirrors src/lib/constants/allergens.ts (Health Canada's priority allergens). Change both together.
create function public.is_allergen(p_value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_value in ('peanuts', 'tree_nuts', 'milk', 'egg', 'wheat', 'soy', 'sesame', 'mustard', 'fish',
                     'shellfish', 'sulphites');
$$;

-- Mirrors PICKABLE_DIETS in src/lib/constants/options.ts.
create function public.is_dish_diet(p_value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_value in ('veg', 'non_veg', 'jain', 'halal');
$$;

create function public.all_allergens(p_values text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(public.is_allergen(v)), true) from unnest(p_values) as v;
$$;

create function public.all_dish_diets(p_values text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(public.is_dish_diet(v)), true) from unnest(p_values) as v;
$$;

grant execute on function public.is_allergen(text), public.is_dish_diet(text), public.all_allergens(text[]),
  public.all_dish_diets(text[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Kitchen-wide delivery settings. Each kitchen sets its own fee (founder decision).
-- ---------------------------------------------------------------------------
alter table public.vendors
  add column delivery_fee_cents integer not null default 0 check (delivery_fee_cents between 0 and 10000),
  add column min_order_cents integer not null default 0 check (min_order_cents between 0 and 100000),
  add column daily_capacity smallint check (daily_capacity between 1 and 1000), -- null = no limit
  add column currency text not null default 'CAD' check (currency = 'CAD');

grant update (delivery_fee_cents, min_order_cents, daily_capacity) on public.vendors to authenticated;

-- ---------------------------------------------------------------------------
-- Delivery cities, days and windows, closed dates.
-- ---------------------------------------------------------------------------
create table public.vendor_zones (
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  city text not null check (public.is_service_city(city)),
  created_at timestamptz not null default now(),
  primary key (vendor_id, city)
);

-- Times are Vancouver local time.
create table public.vendor_delivery_days (
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7), -- ISO: 1 = Monday
  window_start time not null,
  window_end time not null,
  primary key (vendor_id, weekday),
  check (window_end >= window_start + interval '30 minutes')
);

create table public.vendor_closed_dates (
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  closed_on date not null,
  reason text check (char_length(reason) <= 120),
  created_at timestamptz not null default now(),
  primary key (vendor_id, closed_on)
);

-- ---------------------------------------------------------------------------
-- Menu: dishes with diets and allergens, and which dishes are served on which date.
-- ---------------------------------------------------------------------------
create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text check (char_length(description) <= 300),
  diets text[] not null check (cardinality(diets) >= 1 and public.all_dish_diets(diets)),
  allergens_contains text[] not null default '{}' check (public.all_allergens(allergens_contains)),
  allergens_may_contain text[] not null default '{}' check (public.all_allergens(allergens_may_contain)),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, vendor_id),
  -- An allergen is either in the dish or a cross-contact risk, not both.
  check (not (allergens_contains && allergens_may_contain))
);
create index menu_items_vendor_idx on public.menu_items (vendor_id) where deleted_at is null;

create table public.vendor_menu_days (
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  served_on date not null,
  menu_item_id uuid not null,
  primary key (vendor_id, served_on, menu_item_id),
  -- The dish must belong to the same kitchen.
  foreign key (menu_item_id, vendor_id) references public.menu_items (id, vendor_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Plans: prepaid packs of meals (not Stripe subscriptions).
-- ---------------------------------------------------------------------------
create type public.plan_kind as enum ('trial', 'weekly', 'monthly');

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  kind public.plan_kind not null,
  name text not null check (char_length(name) between 1 and 60),
  what_is_in_a_meal text not null check (char_length(what_is_in_a_meal) between 1 and 300),
  meals smallint not null check (meals between 1 and 62),
  price_cents integer not null check (price_cents between 100 and 500000),
  currency text not null default 'CAD' check (currency = 'CAD'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index plans_vendor_idx on public.plans (vendor_id) where deleted_at is null;

create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger menu_items_touch before update on public.menu_items
  for each row execute function public.touch_updated_at();
create trigger plans_touch before update on public.plans
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: the kitchen's owner manages its own rows; admins read everything. Dishes and plans are soft-deleted
-- (orders will point at plans), so owners get no delete on them.
-- ---------------------------------------------------------------------------
alter table public.vendor_zones enable row level security;
alter table public.vendor_delivery_days enable row level security;
alter table public.vendor_closed_dates enable row level security;
alter table public.menu_items enable row level security;
alter table public.vendor_menu_days enable row level security;
alter table public.plans enable row level security;

create policy "Owners read their zones" on public.vendor_zones for select to authenticated
  using ((select public.owns_vendor(vendor_id)));
create policy "Owners add zones" on public.vendor_zones for insert to authenticated
  with check ((select public.owns_vendor(vendor_id)));
create policy "Owners remove zones" on public.vendor_zones for delete to authenticated
  using ((select public.owns_vendor(vendor_id)));
create policy "Admins read zones" on public.vendor_zones for select to authenticated
  using ((select public.is_admin()));

create policy "Owners read their delivery days" on public.vendor_delivery_days for select to authenticated
  using ((select public.owns_vendor(vendor_id)));
create policy "Owners add delivery days" on public.vendor_delivery_days for insert to authenticated
  with check ((select public.owns_vendor(vendor_id)));
create policy "Owners change delivery days" on public.vendor_delivery_days for update to authenticated
  using ((select public.owns_vendor(vendor_id))) with check ((select public.owns_vendor(vendor_id)));
create policy "Owners remove delivery days" on public.vendor_delivery_days for delete to authenticated
  using ((select public.owns_vendor(vendor_id)));
create policy "Admins read delivery days" on public.vendor_delivery_days for select to authenticated
  using ((select public.is_admin()));

create policy "Owners read their closed dates" on public.vendor_closed_dates for select to authenticated
  using ((select public.owns_vendor(vendor_id)));
create policy "Owners add closed dates" on public.vendor_closed_dates for insert to authenticated
  with check ((select public.owns_vendor(vendor_id)));
create policy "Owners remove closed dates" on public.vendor_closed_dates for delete to authenticated
  using ((select public.owns_vendor(vendor_id)));
create policy "Admins read closed dates" on public.vendor_closed_dates for select to authenticated
  using ((select public.is_admin()));

create policy "Owners read their dishes" on public.menu_items for select to authenticated
  using ((select public.owns_vendor(vendor_id)));
create policy "Owners add dishes" on public.menu_items for insert to authenticated
  with check ((select public.owns_vendor(vendor_id)) and deleted_at is null);
create policy "Owners change their dishes" on public.menu_items for update to authenticated
  using ((select public.owns_vendor(vendor_id))) with check ((select public.owns_vendor(vendor_id)));
create policy "Admins read dishes" on public.menu_items for select to authenticated
  using ((select public.is_admin()));

create policy "Owners read their menu days" on public.vendor_menu_days for select to authenticated
  using ((select public.owns_vendor(vendor_id)));
create policy "Owners add menu days" on public.vendor_menu_days for insert to authenticated
  with check ((select public.owns_vendor(vendor_id)));
create policy "Owners remove menu days" on public.vendor_menu_days for delete to authenticated
  using ((select public.owns_vendor(vendor_id)));
create policy "Admins read menu days" on public.vendor_menu_days for select to authenticated
  using ((select public.is_admin()));

create policy "Owners read their plans" on public.plans for select to authenticated
  using ((select public.owns_vendor(vendor_id)));
create policy "Owners add plans" on public.plans for insert to authenticated
  with check ((select public.owns_vendor(vendor_id)) and deleted_at is null);
create policy "Owners change their plans" on public.plans for update to authenticated
  using ((select public.owns_vendor(vendor_id))) with check ((select public.owns_vendor(vendor_id)));
create policy "Admins read plans" on public.plans for select to authenticated
  using ((select public.is_admin()));

grant select, insert, delete on public.vendor_zones to authenticated;
grant select, insert, update, delete on public.vendor_delivery_days to authenticated;
grant select, insert, delete on public.vendor_closed_dates to authenticated;
grant select, insert, delete on public.vendor_menu_days to authenticated;
grant select, insert on public.menu_items to authenticated;
grant update (name, description, diets, allergens_contains, allergens_may_contain, sort_order, deleted_at)
  on public.menu_items to authenticated;
grant select, insert on public.plans to authenticated;
grant update (kind, name, what_is_in_a_meal, meals, price_cents, active, deleted_at)
  on public.plans to authenticated;

grant select on public.vendor_zones, public.vendor_delivery_days, public.vendor_closed_dates, public.menu_items,
  public.vendor_menu_days, public.plans to service_role;
