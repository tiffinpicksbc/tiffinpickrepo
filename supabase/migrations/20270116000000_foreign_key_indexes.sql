-- Indexes for foreign keys that queries and row-level security use, found by checking every public foreign key
-- for a leading index. Tables are small today, so building them is quick; they keep lookups fast as data grows.
-- Columns only written for the record (`*_by`) are left without an index: nothing looks rows up by them.

-- A customer's own rows, checked by row-level security on every read.
create index issues_customer_idx on public.issues (customer_id);
create index reviews_customer_idx on public.reviews (customer_id);
create index kitchen_waitlist_customer_idx on public.kitchen_waitlist (customer_id);

-- Money per order: refunds, payouts held per order, taking money back for an order's issue.
create index ledger_order_idx on public.ledger_entries (order_id) where order_id is not null;

-- Plans: waitlist openings look up waiting places by plan; renewal reminders look up orders by plan.
create index kitchen_waitlist_plan_idx on public.kitchen_waitlist (plan_id);
create index orders_plan_idx on public.orders (plan_id) where plan_id is not null;

-- Admin: Stripe check findings by kitchen.
create index reconciliation_findings_vendor_idx on public.reconciliation_findings (vendor_id)
  where vendor_id is not null;

-- Removing a dish cascades to the days it is served on (looked up by dish).
create index vendor_menu_days_item_idx on public.vendor_menu_days (menu_item_id, vendor_id);
