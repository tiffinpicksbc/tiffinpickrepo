-- Kitchen onboarding (founder, 2026-12-22).
-- 1. A kitchen agrees to its own terms. Accepting the agreement stores a copy of the kitchen's terms in force
--    (commission, payouts and new-kitchen protections). If an admin later changes that kitchen's terms, the copy no
--    longer matches: the kitchen is unlisted (orders already placed carry on) until the owner reads and accepts the
--    new terms in the portal.
-- 2. Test kitchens need no permit or FOODSAFE upload: they can be sent for review and approved without documents,
--    and go live without a permit check (no "permit checked" is ever recorded or shown for them).

alter table public.vendors add column agreement_terms jsonb;

-- An approved kitchen has a permit check, unless it is a test kitchen.
alter table public.vendors drop constraint vendors_approved_needs_permit_check;
alter table public.vendors add constraint vendors_approved_needs_permit_check
  check (status <> 'approved' or is_test or (permit_checked_at is not null and permit_expires_on is not null));

-- The kitchen's terms that an agreement covers (not dates that move on their own).
create function public.vendor_terms_snapshot(p_vendor uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'commission_bps', coalesce(v.commission_bps, s.default_commission_bps),
    'payout_frequency', coalesce(v.payout_frequency, s.default_payout_frequency),
    'payout_weekday', coalesce(v.payout_weekday, s.default_payout_weekday),
    'reserve_bps', coalesce(v.reserve_bps, s.default_reserve_bps),
    'new_kitchen_days', coalesce(v.new_kitchen_days, s.default_new_kitchen_days),
    'first_payout_delay_days', coalesce(v.first_payout_delay_days, s.default_first_payout_delay_days),
    'daily_order_limit', case when v.new_kitchen_daily_order_limit = 0 then null
                              else coalesce(v.new_kitchen_daily_order_limit, s.default_new_kitchen_daily_order_limit) end)
  from public.vendors v cross join public.platform_settings s
  where v.id = p_vendor;
$$;
revoke execute on function public.vendor_terms_snapshot(uuid) from public, anon, authenticated;
grant execute on function public.vendor_terms_snapshot(uuid) to service_role;

-- Kitchens that already accepted did so on the terms they have now.
update public.vendors set agreement_terms = public.vendor_terms_snapshot(id) where agreement_accepted_at is not null;

-- The owner's agreement covers their terms as they stand now; false once an admin has changed them since.
create function public.my_terms_accepted()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select v.agreement_accepted_at is not null
     and v.agreement_terms is not distinct from public.vendor_terms_snapshot(v.id)
  from public.vendors v where v.owner_id = (select auth.uid()) and v.deleted_at is null;
$$;
revoke execute on function public.my_terms_accepted() from public, anon;
grant execute on function public.my_terms_accepted() to authenticated;

create or replace function public.accept_vendor_agreement(p_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.vendors
  set agreement_version = p_version, agreement_accepted_at = now(), updated_at = now(),
      agreement_terms = public.vendor_terms_snapshot(id)
  where owner_id = (select auth.uid()) and deleted_at is null;
  if not found then
    raise exception 'No kitchen for this account' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.vendor_is_listed(v public.vendors)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.vendor_is_live(v)
     and v.leaving_on is null
     and (v.agreement_terms is null or v.agreement_terms = public.vendor_terms_snapshot(v.id))
     and exists (select 1 from public.plans p where p.vendor_id = v.id and p.active and p.deleted_at is null)
     and exists (select 1 from public.menu_items m where m.vendor_id = v.id and m.deleted_at is null)
     and exists (select 1 from public.vendor_zones z where z.vendor_id = v.id)
     and exists (select 1 from public.vendor_delivery_days d where d.vendor_id = v.id);
$$;

create or replace function public.vendor_is_live(v public.vendors)
returns boolean
language sql
stable
set search_path = ''
as $$
  select v.status = 'approved'
     and v.deleted_at is null
     and (v.is_test or (v.permit_checked_at is not null and v.permit_expires_on >= current_date))
     and v.payouts_enabled;
$$;

create or replace function public.submit_my_kitchen()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.vendors;
begin
  select * into v from public.vendors where owner_id = (select auth.uid()) and deleted_at is null;
  if v.id is null then
    raise exception 'No kitchen for this account' using errcode = '42501';
  end if;
  if v.status not in ('draft', 'rejected') then
    raise exception 'This kitchen is not waiting to be submitted' using errcode = 'P0001';
  end if;
  if v.agreement_accepted_at is null then
    raise exception 'Accept the agreement first' using errcode = 'P0001';
  end if;
  if not v.is_test and (not exists (select 1 from public.vendor_documents where vendor_id = v.id and kind = 'health_permit' and status <> 'rejected')
     or not exists (select 1 from public.vendor_documents where vendor_id = v.id and kind = 'foodsafe' and status <> 'rejected')) then
    raise exception 'Upload your health permit and FOODSAFE certificate first' using errcode = 'P0001';
  end if;
  update public.vendors set status = 'submitted', submitted_at = now(), updated_at = now() where id = v.id;
end;
$$;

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

  if p_decision = 'approved' and not coalesce((select is_test from public.vendors where id = p_vendor), false) then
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
      permit_checked_at = case when p_decision = 'approved' and v_expires is not null then now() else permit_checked_at end,
      permit_checked_by = case when p_decision = 'approved' and v_expires is not null then v_uid else permit_checked_by end,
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
