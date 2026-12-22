-- Kitchen accountability and payout protections (founder decision, 2026-12-22): Tiffin Picks is the platform
-- that brings customers and kitchens together; kitchens are accountable for their food, permits, allergens,
-- delivery and customers, and carry the cost of refunds, chargebacks and negative balances they cause.
--
-- Four protections, each with a platform default and an optional per-kitchen override (null = default):
--   reserve_bps                  share of each payout held back during the new-kitchen period (1000 = 10%)
--   new_kitchen_days             length of the new-kitchen period, counted from first approval
--   first_payout_delay_days      days after a kitchen's first delivery before its first payout
--   new_kitchen_daily_order_limit  most orders per delivery day during the new-kitchen period (null = no limit)

alter table public.platform_settings
  add column default_reserve_bps integer not null default 1000
    check (default_reserve_bps between 0 and 5000),
  add column default_new_kitchen_days smallint not null default 60
    check (default_new_kitchen_days between 0 and 365),
  add column default_first_payout_delay_days smallint not null default 14
    check (default_first_payout_delay_days between 0 and 60),
  add column default_new_kitchen_daily_order_limit smallint default 25
    check (default_new_kitchen_daily_order_limit between 1 and 1000);

grant update (default_reserve_bps, default_new_kitchen_days, default_first_payout_delay_days,
              default_new_kitchen_daily_order_limit)
  on public.platform_settings to authenticated;

alter table public.vendors
  add column reserve_bps integer check (reserve_bps between 0 and 5000),
  add column new_kitchen_days smallint check (new_kitchen_days between 0 and 365),
  add column first_payout_delay_days smallint check (first_payout_delay_days between 0 and 60),
  -- 0 here means "no limit for this kitchen", overriding a platform limit; null means "use the default".
  add column new_kitchen_daily_order_limit smallint check (new_kitchen_daily_order_limit between 0 and 1000),
  add column first_approved_at timestamptz;

update public.vendors set first_approved_at = permit_checked_at where status = 'approved' and first_approved_at is null;

-- Admins edit the overrides through the existing admin update policy.
grant update (reserve_bps, new_kitchen_days, first_payout_delay_days, new_kitchen_daily_order_limit)
  on public.vendors to authenticated;

-- The guard covers the new columns too.
create or replace function public.guard_vendor_admin_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' and not (select public.is_admin()) and (
    new.commission_bps is distinct from old.commission_bps
    or new.payout_frequency is distinct from old.payout_frequency
    or new.payout_weekday is distinct from old.payout_weekday
    or new.terms_note is distinct from old.terms_note
    or new.reserve_bps is distinct from old.reserve_bps
    or new.new_kitchen_days is distinct from old.new_kitchen_days
    or new.first_payout_delay_days is distinct from old.first_payout_delay_days
    or new.new_kitchen_daily_order_limit is distinct from old.new_kitchen_daily_order_limit
    or new.first_approved_at is distinct from old.first_approved_at
    or new.status is distinct from old.status
    or new.permit_checked_at is distinct from old.permit_checked_at
    or new.permit_checked_by is distinct from old.permit_checked_by
    or new.permit_expires_on is distinct from old.permit_expires_on
    or new.reviewed_at is distinct from old.reviewed_at
    or new.reviewed_by is distinct from old.reviewed_by
    or new.review_note is distinct from old.review_note
    or new.stripe_account_id is distinct from old.stripe_account_id
    or new.payouts_enabled is distinct from old.payouts_enabled
    or new.owner_id is distinct from old.owner_id
  ) then
    raise exception 'Only admins can change a kitchen''s status, review or terms' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- Approval now also records the first approval, which starts the new-kitchen period.
create or replace function public.review_kitchen(p_vendor uuid, p_decision public.vendor_status, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_expires date;
begin
  if not (select public.is_admin()) then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected', 'suspended', 'removed') then
    raise exception 'Unknown decision' using errcode = 'P0001';
  end if;

  if p_decision = 'approved' then
    select min(expires_on) into v_expires
    from public.vendor_documents
    where vendor_id = p_vendor and kind = 'health_permit' and status = 'accepted'
      and (expires_on is null or expires_on >= current_date);
    if not exists (select 1 from public.vendor_documents
                   where vendor_id = p_vendor and kind = 'health_permit' and status = 'accepted'
                     and expires_on >= current_date)
       or not exists (select 1 from public.vendor_documents
                      where vendor_id = p_vendor and kind = 'foodsafe' and status = 'accepted') then
      raise exception 'Accept an unexpired health permit (with its expiry date) and a FOODSAFE certificate first'
        using errcode = 'P0001';
    end if;
  end if;

  update public.vendors
  set status = p_decision,
      review_note = nullif(trim(p_note), ''),
      reviewed_at = now(),
      reviewed_by = v_uid,
      permit_checked_at = case when p_decision = 'approved' then now() else permit_checked_at end,
      permit_checked_by = case when p_decision = 'approved' then v_uid else permit_checked_by end,
      permit_expires_on = case when p_decision = 'approved' then v_expires else permit_expires_on end,
      first_approved_at = case when p_decision = 'approved' then coalesce(first_approved_at, now())
                               else first_approved_at end,
      deleted_at = case when p_decision = 'removed' then now() else deleted_at end,
      updated_at = now()
  where id = p_vendor;
  if not found then
    raise exception 'No such kitchen' using errcode = 'P0001';
  end if;

  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (v_uid, 'review_kitchen', 'vendors', p_vendor::text,
          jsonb_build_object('decision', p_decision, 'note', nullif(trim(p_note), ''), 'permit_expires_on', v_expires));
end;
$$;

-- vendor_terms gains the protections; the return type changes, so it is dropped and recreated.
drop function public.vendor_terms(uuid);

create function public.vendor_terms(p_vendor uuid)
returns table (
  commission_bps integer,
  commission_is_default boolean,
  payout_frequency public.payout_frequency,
  payout_weekday smallint,
  reserve_bps integer,
  new_kitchen_days smallint,
  first_payout_delay_days smallint,
  new_kitchen_daily_order_limit smallint, -- null = no limit
  new_kitchen_until date,                 -- null until first approval
  protections_are_default boolean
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
    coalesce(v.payout_weekday, s.default_payout_weekday),
    coalesce(v.reserve_bps, s.default_reserve_bps),
    coalesce(v.new_kitchen_days, s.default_new_kitchen_days),
    coalesce(v.first_payout_delay_days, s.default_first_payout_delay_days),
    case when v.new_kitchen_daily_order_limit = 0 then null
         else coalesce(v.new_kitchen_daily_order_limit, s.default_new_kitchen_daily_order_limit) end,
    (v.first_approved_at at time zone 'America/Vancouver')::date
      + coalesce(v.new_kitchen_days, s.default_new_kitchen_days),
    v.reserve_bps is null and v.new_kitchen_days is null and v.first_payout_delay_days is null
      and v.new_kitchen_daily_order_limit is null
  from public.vendors v
  cross join public.platform_settings s
  where v.id = p_vendor
    and (v.owner_id = (select auth.uid()) or (select public.is_admin()) or (select auth.role()) = 'service_role');
$$;

revoke execute on function public.vendor_terms(uuid) from public, anon;
grant execute on function public.vendor_terms(uuid) to authenticated, service_role;
