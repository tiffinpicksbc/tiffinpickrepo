-- PHASE 2 SCHEMA: DRAFT FOR FOUNDER REVIEW. NOT APPLIED.
--
-- This file lives in docs/, not supabase/migrations/, so nothing runs it. Once approved it is split into
-- migrations (one per milestone, see plan.md), each with explicit grants and an RLS test for every policy.
-- Builds on Phase 1: profiles (role customer | vendor | admin), is_admin(), audit_log, is_service_city().
-- Money: integer cents + currency 'CAD'. Times: timestamptz (UTC). Soft delete where history matters.

-- ---------------------------------------------------------------------------
-- Settings: the commission rate lives here, never in code.
-- ---------------------------------------------------------------------------
create table public.platform_settings (
  id boolean primary key default true check (id), -- exactly one row
  default_commission_bps integer not null default 1500 check (default_commission_bps between 0 and 5000), -- 1500 = 15%
  order_cutoff_hours integer not null default 12 check (order_cutoff_hours between 1 and 72),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

-- ---------------------------------------------------------------------------
-- Vendors and their documents
-- ---------------------------------------------------------------------------
create type public.vendor_status as enum ('draft', 'submitted', 'approved', 'rejected', 'suspended', 'removed');

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users (id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  business_name text not null check (char_length(business_name) between 2 and 80),
  about text check (char_length(about) <= 1000),
  base_city text not null check (public.is_service_city(base_city)),
  cuisines text[] not null default '{}',
  diets text[] not null default '{}',
  phone text not null,
  status public.vendor_status not null default 'draft',
  -- Set only by an admin, after reviewing permit documents. Drives the "Permit checked" label.
  permit_checked_at timestamptz,
  permit_checked_by uuid references auth.users (id),
  permit_expires_on date,
  agreement_version text,           -- vendor agreement accepted (DRAFT text until a lawyer writes it)
  agreement_accepted_at timestamptz,
  stripe_account_id text unique,    -- Stripe Connect Express account
  payouts_enabled boolean not null default false, -- mirrored from Stripe webhooks
  commission_bps integer check (commission_bps between 0 and 5000), -- per-kitchen override; null = default
  payout_frequency text not null default 'weekly' check (payout_frequency in ('weekly', 'biweekly', 'monthly')),
  payout_weekday smallint not null default 1 check (payout_weekday between 1 and 7),
  daily_capacity integer check (daily_capacity between 1 and 1000),
  delivery_fee_cents integer not null default 0 check (delivery_fee_cents >= 0),
  min_order_cents integer not null default 0 check (min_order_cents >= 0),
  currency text not null default 'CAD' check (currency = 'CAD'),
  -- Allergens declared by the vendor (values from src/lib/constants/allergens.ts).
  allergens_contains text[] not null default '{}',
  allergens_may_contain text[] not null default '{}',
  cancellation_rules text check (char_length(cancellation_rules) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- A vendor is live (visible to customers, can take orders) only when all of these hold.
create function public.vendor_is_live(v public.vendors)
returns boolean language sql stable set search_path = '' as $$
  select v.status = 'approved'
     and v.deleted_at is null
     and v.permit_checked_at is not null
     and (v.permit_expires_on is null or v.permit_expires_on >= current_date)
     and v.payouts_enabled;
$$;

create type public.document_kind as enum ('food_permit', 'foodsafe_certificate', 'insurance', 'other');
create type public.document_status as enum ('pending', 'accepted', 'rejected');

create table public.vendor_documents (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  kind public.document_kind not null,
  storage_path text not null unique, -- private bucket "vendor-documents", read via signed URLs only
  issuing_authority text,            -- e.g. Fraser Health, Vancouver Coastal Health (TODO(compliance))
  expires_on date,
  status public.document_status not null default 'pending',
  reviewed_by uuid references auth.users (id),
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now()
);

create table public.vendor_zones (
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  city text not null check (public.is_service_city(city)),
  primary key (vendor_id, city)
);

create table public.vendor_delivery_days (
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7), -- ISO: 1 = Monday
  window_start time not null,
  window_end time not null check (window_end > window_start),
  primary key (vendor_id, weekday)
);

create table public.vendor_closed_dates (
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  closed_on date not null,
  reason text,
  primary key (vendor_id, closed_on)
);

-- ---------------------------------------------------------------------------
-- Menus and plans
-- ---------------------------------------------------------------------------
create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text check (char_length(description) <= 300),
  diet text not null check (diet in ('veg', 'non_veg', 'jain', 'halal')),
  sort_order integer not null default 0,
  deleted_at timestamptz
);

create type public.plan_kind as enum ('trial', 'weekly', 'monthly');

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  kind public.plan_kind not null,
  name text not null check (char_length(name) between 1 and 60),
  what_is_in_a_meal text not null check (char_length(what_is_in_a_meal) <= 300),
  meals integer not null check (meals between 1 and 62),
  price_cents integer not null check (price_cents > 0),
  currency text not null default 'CAD' check (currency = 'CAD'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Orders and deliveries. One order = one paid plan (or one catering quote).
-- Prices are copied onto the order so later menu changes never rewrite history.
-- ---------------------------------------------------------------------------
create type public.order_status as enum (
  'pending_payment', 'awaiting_vendor', 'active', 'paused', 'completed', 'cancelled', 'declined', 'refunded'
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete restrict,
  vendor_id uuid not null references public.vendors (id) on delete restrict,
  plan_id uuid references public.plans (id),
  catering_quote_id uuid, -- set for catering orders (fk added below)
  status public.order_status not null default 'pending_payment',
  meals integer not null check (meals > 0),
  delivery_city text not null check (public.is_service_city(delivery_city)),
  delivery_address text not null check (char_length(delivery_address) <= 300),
  delivery_notes text check (char_length(delivery_notes) <= 300),
  starts_on date not null,
  subtotal_cents integer not null check (subtotal_cents >= 0),
  delivery_fee_cents integer not null check (delivery_fee_cents >= 0),
  tax_cents integer not null default 0 check (tax_cents >= 0), -- rules to confirm with an accountant
  total_cents integer not null check (total_cents = subtotal_cents + delivery_fee_cents + tax_cents),
  commission_bps integer not null, -- copied from platform_settings at checkout
  commission_cents integer not null check (commission_cents >= 0),
  currency text not null default 'CAD' check (currency = 'CAD'),
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((plan_id is null) <> (catering_quote_id is null))
);

create type public.delivery_status as enum (
  'scheduled', 'skipped', 'out_for_delivery', 'delivered', 'failed', 'cancelled'
);

-- One row per meal day. Skipping before the cutoff moves the meal to the next delivery day.
create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  vendor_id uuid not null references public.vendors (id),
  deliver_on date not null,
  status public.delivery_status not null default 'scheduled',
  failure_reason text,
  -- Dispatch details, shown to the customer when the kitchen marks it out for delivery.
  dispatched_at timestamptz,
  eta_from timestamptz,
  eta_to timestamptz,
  courier_name text check (char_length(courier_name) <= 60),
  delivered_at timestamptz,
  delivered_photo_path text, -- private bucket "delivery-photos"
  updated_at timestamptz not null default now(),
  unique (order_id, deliver_on)
);

-- ---------------------------------------------------------------------------
-- Reviews and issues
-- ---------------------------------------------------------------------------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id), -- one review per order, only after a delivery
  vendor_id uuid not null references public.vendors (id),
  customer_id uuid not null references auth.users (id),
  rating smallint not null check (rating between 1 and 5),
  body text check (char_length(body) <= 1000),
  created_at timestamptz not null default now(),
  hidden_at timestamptz, -- admins can hide abusive reviews; history kept
  hidden_by uuid references auth.users (id)
);

create type public.issue_status as enum ('open', 'refunded', 'rejected', 'resolved');

create table public.issue_reports (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.deliveries (id),
  customer_id uuid not null references auth.users (id),
  kind text not null check (kind in ('not_delivered', 'late', 'wrong_item', 'quality', 'other')),
  details text not null check (char_length(details) <= 1000),
  photo_path text, -- private bucket "issue-photos"
  status public.issue_status not null default 'open',
  refund_cents integer check (refund_cents >= 0),
  resolved_by uuid references auth.users (id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Catering
-- ---------------------------------------------------------------------------
create table public.catering_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id),
  city text not null check (public.is_service_city(city)),
  event_on date not null,
  guests integer not null check (guests between 10 and 2000),
  diets text[] not null default '{}',
  budget_cents integer check (budget_cents > 0),
  details text check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'booked', 'closed')),
  created_at timestamptz not null default now()
);

create table public.catering_quotes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.catering_requests (id) on delete cascade,
  vendor_id uuid not null references public.vendors (id),
  price_cents integer not null check (price_cents > 0),
  currency text not null default 'CAD' check (currency = 'CAD'),
  message text check (char_length(message) <= 1000),
  valid_until date not null,
  status text not null default 'sent' check (status in ('sent', 'accepted', 'declined', 'expired')),
  created_at timestamptz not null default now(),
  unique (request_id, vendor_id)
);

alter table public.orders
  add constraint orders_catering_quote_fk foreign key (catering_quote_id) references public.catering_quotes (id);

-- ---------------------------------------------------------------------------
-- Money out: payouts, and refunds for vendor failures deducted from the next payout.
-- ---------------------------------------------------------------------------
create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id),
  period_start date not null,
  period_end date not null check (period_end >= period_start),
  gross_cents integer not null,       -- delivered meals in the period
  commission_cents integer not null,
  deductions_cents integer not null default 0,
  net_cents integer not null check (net_cents = gross_cents - commission_cents - deductions_cents),
  currency text not null default 'CAD' check (currency = 'CAD'),
  status text not null default 'draft' check (status in ('draft', 'approved', 'paid', 'failed')),
  stripe_transfer_id text unique,
  approved_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  unique (vendor_id, period_start)
);

create table public.payout_adjustments (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id),
  issue_report_id uuid references public.issue_reports (id),
  amount_cents integer not null check (amount_cents > 0), -- always deducted
  reason text not null,
  payout_id uuid references public.payouts (id), -- set when taken off a payout
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

-- Stripe webhook events, stored once so a retried webhook never applies twice.
create table public.stripe_events (
  id text primary key, -- Stripe event id
  type text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

-- ---------------------------------------------------------------------------
-- RLS outline (each becomes explicit policies + tests in the migrations)
-- ---------------------------------------------------------------------------
-- anon:      select live vendors (vendor_is_live), their zones, days, menu items, active plans, visible
--            reviews. Nothing else. No document, order or payout access ever.
-- customer:  own orders, deliveries, reviews, issue reports, catering requests; quotes on own requests.
--            Inserts go through server actions (validated, rate-limited); status changes are server-side.
-- vendor:    own vendor row (not status / permit / payouts fields), own documents (upload + read),
--            zones, days, closed dates, menu, plans; orders and deliveries for their kitchen (status
--            updates only); open catering requests in their zones; own quotes, payouts, adjustments.
-- admin:     read everything; vendor status, document review, refunds, payouts via audited server actions.
-- service:   Stripe webhooks and payout runs only, on the server.

alter table public.platform_settings enable row level security;
alter table public.vendors enable row level security;
alter table public.vendor_documents enable row level security;
alter table public.vendor_zones enable row level security;
alter table public.vendor_delivery_days enable row level security;
alter table public.vendor_closed_dates enable row level security;
alter table public.menu_items enable row level security;
alter table public.plans enable row level security;
alter table public.orders enable row level security;
alter table public.deliveries enable row level security;
alter table public.reviews enable row level security;
alter table public.issue_reports enable row level security;
alter table public.catering_requests enable row level security;
alter table public.catering_quotes enable row level security;
alter table public.payouts enable row level security;
alter table public.payout_adjustments enable row level security;
alter table public.stripe_events enable row level security;
