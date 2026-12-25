-- Commission by who found the customer (founder, 2026-12-25: "Yes, start with 15% then 10% and 5%", "$5 welcome
-- credit for kitchen customers", "these rules needs to be have some kind of rule book ... not publicly available, but
-- should have a placeholder in admin so that if somebody asks, I can share it with the kitchen", "they should be like
-- a setup so that we can adjust those as a parameter").
--
-- Step 1: the numbers and the rule book. Later migrations use them at checkout and in payouts.
--   default_commission_bps (15%, already here, set with the other defaults) is the rate on a customer Tiffin Picks found, for their first
--   found_intro_months (2) months with that kitchen; then found_later_commission_bps (10%). A customer the kitchen
--   brought through its own link: own_customer_commission_bps (5%). A kitchen's link is remembered for
--   kitchen_link_days (30); a kitchen can say "I already knew this customer" within own_claim_days (14).
--   Kitchen customers get own_welcome_credit_cents ($5) instead of the welcome credit, and no thank-you credits.

alter table public.platform_settings
  add column found_intro_months smallint not null default 2 check (found_intro_months between 0 and 24),
  add column found_later_commission_bps integer not null default 1000
    check (found_later_commission_bps between 0 and 5000),
  add column own_customer_commission_bps integer not null default 500
    check (own_customer_commission_bps between 0 and 5000),
  add column kitchen_link_days smallint not null default 30 check (kitchen_link_days between 1 and 90),
  add column own_claim_days smallint not null default 14 check (own_claim_days between 0 and 60),
  add column own_welcome_credit_cents integer not null default 500
    check (own_welcome_credit_cents between 0 and 5000);

create function public.set_commission_model(
  p_found_intro_months integer,
  p_found_later_bps integer,
  p_own_bps integer,
  p_link_days integer,
  p_claim_days integer,
  p_own_welcome_credit_cents integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can change settings' using errcode = '42501';
  end if;
  update public.platform_settings
     set found_intro_months = p_found_intro_months,
         found_later_commission_bps = p_found_later_bps, own_customer_commission_bps = p_own_bps,
         kitchen_link_days = p_link_days, own_claim_days = p_claim_days,
         own_welcome_credit_cents = p_own_welcome_credit_cents,
         updated_at = now(), updated_by = auth.uid()
   where id;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (auth.uid(), 'set_commission_model', 'platform_settings', 'true',
          jsonb_build_object('found_intro_months', p_found_intro_months,
                             'found_later_bps', p_found_later_bps, 'own_bps', p_own_bps,
                             'link_days', p_link_days, 'claim_days', p_claim_days,
                             'own_welcome_credit_cents', p_own_welcome_credit_cents));
end;
$$;
revoke execute on function public.set_commission_model(integer, integer, integer, integer, integer, integer)
  from public, anon;
grant execute on function public.set_commission_model(integer, integer, integer, integer, integer, integer)
  to authenticated;

-- The rule book: admin-only versions of the text (with {placeholders} for the numbers above), and the copies shared
-- with one kitchen at a time (the text as it read that day, numbers filled in, so a later change never alters what a
-- kitchen was given). Never public.
create table public.kitchen_rule_books (
  version integer primary key check (version >= 1),
  body text not null check (char_length(body) between 50 and 40000),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
alter table public.kitchen_rule_books enable row level security;
grant select on public.kitchen_rule_books to authenticated;
grant select on public.kitchen_rule_books to service_role;
create policy kitchen_rule_books_admin_read on public.kitchen_rule_books
  for select to authenticated using (public.is_admin());

create table public.kitchen_rule_book_shares (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id),
  version integer not null references public.kitchen_rule_books (version),
  body text not null check (char_length(body) between 50 and 40000),
  shared_by uuid references auth.users (id),
  shared_at timestamptz not null default now()
);
create index kitchen_rule_book_shares_vendor_idx on public.kitchen_rule_book_shares (vendor_id, shared_at desc);
create index kitchen_rule_book_shares_version_idx on public.kitchen_rule_book_shares (version);
alter table public.kitchen_rule_book_shares enable row level security;
grant select on public.kitchen_rule_book_shares to authenticated;
grant select on public.kitchen_rule_book_shares to service_role;
-- Admins read every copy; a kitchen's owner reads the copies shared with that kitchen. Nobody writes directly.
create policy kitchen_rule_book_shares_read on public.kitchen_rule_book_shares
  for select to authenticated using (public.is_admin() or public.owns_vendor(vendor_id));

-- Admin: saves the text as a new version (versions never change).
create function public.save_kitchen_rule_book(p_body text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v integer;
begin
  if not public.is_admin() then
    raise exception 'Only admins can change the rule book' using errcode = '42501';
  end if;
  select coalesce(max(version), 0) + 1 into v from public.kitchen_rule_books;
  insert into public.kitchen_rule_books (version, body, created_by) values (v, p_body, auth.uid());
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (auth.uid(), 'save_kitchen_rule_book', 'kitchen_rule_books', v::text, jsonb_build_object('version', v));
  return v;
end;
$$;
revoke execute on function public.save_kitchen_rule_book(text) from public, anon;
grant execute on function public.save_kitchen_rule_book(text) to authenticated;

-- Admin: shares a version with one kitchen, the text with the numbers filled in (by the server). Returns the owner, to
-- email.
create function public.share_kitchen_rule_book(p_vendor uuid, p_version integer, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if not public.is_admin() then
    raise exception 'Only admins can share the rule book' using errcode = '42501';
  end if;
  select owner_id into v_owner from public.vendors where id = p_vendor and deleted_at is null;
  if v_owner is null then
    raise exception 'No such kitchen' using errcode = 'P0002';
  end if;
  insert into public.kitchen_rule_book_shares (vendor_id, version, body, shared_by)
  values (p_vendor, p_version, p_body, auth.uid());
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (auth.uid(), 'share_kitchen_rule_book', 'vendors', p_vendor::text, jsonb_build_object('version', p_version));
  return v_owner;
end;
$$;
revoke execute on function public.share_kitchen_rule_book(uuid, integer, text) from public, anon;
grant execute on function public.share_kitchen_rule_book(uuid, integer, text) to authenticated;
