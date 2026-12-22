-- Phase 2: the shared foundation for orders. Checkout (milestone 4), kitchen orders and dispatch (5), problems,
-- reviews and payouts (6) and catering (7) all build on these tables.
--
-- One order = one paid plan (or, later, one accepted catering quote). Prices, the plan and the commission are
-- copied onto the order so later changes never rewrite history. Each meal is one row in deliveries.
-- Nobody writes these tables directly: the server does, through validated server code and security-definer
-- functions added by each milestone. Customers, kitchens and admins read what is theirs.

create type public.order_status as enum (
  'pending_payment', -- checkout started, not paid; expires
  'awaiting_kitchen', -- paid; the kitchen accepts or declines (milestone 5)
  'active', -- accepted; meals being delivered
  'paused', -- the customer paused upcoming meals
  'completed', -- every meal delivered or otherwise settled
  'cancelled', -- cancelled by the customer, or checkout expired
  'declined' -- declined by the kitchen; refunded in full
);

create type public.delivery_status as enum (
  'scheduled', 'skipped', 'out_for_delivery', 'delivered', 'failed', 'cancelled'
);

-- Changes and skips close this many hours before a delivery window starts (founder default: 12).
alter table public.platform_settings
  add column change_cutoff_hours smallint not null default 12 check (change_cutoff_hours between 1 and 72);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  -- Short code people can read out ("TP-7F3K2Q"), unique.
  code text not null unique default ('TP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))),
  customer_id uuid not null references auth.users (id) on delete restrict,
  vendor_id uuid not null references public.vendors (id) on delete restrict,
  plan_id uuid references public.plans (id) on delete restrict,
  catering_quote_id uuid, -- catering orders (milestone 7 adds the foreign key)
  status public.order_status not null default 'pending_payment',
  -- Snapshot of what was bought.
  plan_name text check (char_length(plan_name) <= 60),
  plan_kind public.plan_kind,
  what_is_in_a_meal text check (char_length(what_is_in_a_meal) <= 300),
  meals smallint not null check (meals between 1 and 62),
  -- Where and to whom. The kitchen sees these to deliver; they stay private to the customer, kitchen and admins.
  customer_name text not null check (char_length(customer_name) between 1 and 80),
  delivery_phone text not null check (delivery_phone ~ '^\+1[2-9][0-9]{9}$'),
  delivery_city text not null check (public.is_service_city(delivery_city)),
  delivery_address text not null check (char_length(delivery_address) between 5 and 300),
  delivery_notes text check (char_length(delivery_notes) <= 300),
  starts_on date not null,
  -- Money, in cents. Commission is charged on the food (subtotal), not on the delivery fee.
  subtotal_cents integer not null check (subtotal_cents >= 0),
  delivery_fee_cents integer not null check (delivery_fee_cents >= 0),
  tax_cents integer not null default 0 check (tax_cents = 0), -- no tax until an accountant confirms the rules
  total_cents integer not null check (total_cents = subtotal_cents + delivery_fee_cents + tax_cents),
  commission_bps integer not null check (commission_bps between 0 and 5000),
  commission_cents integer not null check (commission_cents between 0 and subtotal_cents),
  refunded_cents integer not null default 0 check (refunded_cents between 0 and total_cents),
  currency text not null default 'CAD' check (currency = 'CAD'),
  -- Stripe (test mode). Destination charge on the platform; the kitchen's account receives the transfer.
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((plan_id is null) <> (catering_quote_id is null)),
  check ((status = 'pending_payment') = (paid_at is null) or status in ('cancelled'))
);
create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_vendor_idx on public.orders (vendor_id, created_at desc);

-- One row per meal. The delivery window is copied from the kitchen's settings when the meal is scheduled.
create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  vendor_id uuid not null references public.vendors (id) on delete restrict,
  deliver_on date not null,
  window_start time not null,
  window_end time not null,
  status public.delivery_status not null default 'scheduled',
  failure_reason text check (char_length(failure_reason) <= 300),
  -- Dispatch details (milestone 5): who is delivering and when to expect it. No live tracking.
  dispatched_at timestamptz,
  eta_from timestamptz,
  eta_to timestamptz,
  courier_name text check (char_length(courier_name) <= 60),
  delivered_at timestamptz,
  delivered_photo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, deliver_on)
);
create index deliveries_vendor_day_idx on public.deliveries (vendor_id, deliver_on);

create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();
create trigger deliveries_touch before update on public.deliveries
  for each row execute function public.touch_updated_at();

-- Every movement of money, as Stripe reports it. Positive = money in to the platform's books for that order,
-- negative = money out. Written by the server only; the daily reconciliation compares it with Stripe.
create type public.ledger_kind as enum (
  'charge', -- customer paid (total)
  'application_fee', -- our commission on that charge
  'refund', -- money back to the customer
  'application_fee_refund', -- commission returned with a refund
  'transfer_reversal', -- money taken back from the kitchen with a refund
  'dispute', -- chargeback opened
  'dispute_fee', -- Stripe's dispute fee
  'adjustment', -- deduction from a kitchen's next payout (e.g. a refund it caused)
  'payout' -- paid out to the kitchen's bank
);

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id) on delete restrict,
  order_id uuid references public.orders (id) on delete restrict,
  kind public.ledger_kind not null,
  amount_cents integer not null,
  currency text not null default 'CAD' check (currency = 'CAD'),
  -- The Stripe object behind it (charge, refund, fee, transfer reversal, dispute, payout): recorded once.
  stripe_object_id text,
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (kind, stripe_object_id)
);
create index ledger_vendor_idx on public.ledger_entries (vendor_id, created_at);

-- ---------------------------------------------------------------------------
-- Read access. No insert, update or delete for signed-in users: milestones add functions for each change.
-- ---------------------------------------------------------------------------
alter table public.orders enable row level security;
alter table public.deliveries enable row level security;
alter table public.ledger_entries enable row level security;

create policy "Customers read their orders" on public.orders for select to authenticated
  using (customer_id = (select auth.uid()));
create policy "Kitchens read their paid orders" on public.orders for select to authenticated
  using (status <> 'pending_payment' and (select public.owns_vendor(vendor_id)));
create policy "Admins read orders" on public.orders for select to authenticated
  using ((select public.is_admin()));

create policy "Customers read their deliveries" on public.deliveries for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = (select auth.uid())));
create policy "Kitchens read their deliveries" on public.deliveries for select to authenticated
  using ((select public.owns_vendor(vendor_id)));
create policy "Admins read deliveries" on public.deliveries for select to authenticated
  using ((select public.is_admin()));

create policy "Kitchens read their ledger" on public.ledger_entries for select to authenticated
  using ((select public.owns_vendor(vendor_id)));
create policy "Admins read the ledger" on public.ledger_entries for select to authenticated
  using ((select public.is_admin()));

grant select on public.orders, public.deliveries, public.ledger_entries to authenticated;
grant select, insert, update on public.orders, public.deliveries to service_role;
grant select, insert on public.ledger_entries to service_role;
