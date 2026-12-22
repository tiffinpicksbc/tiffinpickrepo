-- Payout setup failed on the live site (2026-12-22): Stripe created the kitchen's account, but saving its id on the
-- kitchen with the service role hit "permission denied for function is_admin" in guard_vendor_admin_columns().
-- Local databases grant every function to service_role by default, so tests did not see it.

create or replace function public.guard_vendor_admin_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Only signed-in users are checked. The server (service role) and security-definer functions never reach the
  -- is_admin() call: Postgres checks the right to run a function for whoever runs the trigger, even when the
  -- condition would not need it, and the hosted database does not grant is_admin() to the service role.
  if current_user <> 'authenticated' then
    new.updated_at := now();
    return new;
  end if;
  if not (select public.is_admin()) and (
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
    or new.stripe_details_due is distinct from old.stripe_details_due
    or new.stripe_payout_failed_at is distinct from old.stripe_payout_failed_at
    or new.owner_id is distinct from old.owner_id
  ) then
    raise exception 'Only admins can change a kitchen''s status, review or terms' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end;
$$;


-- is_admin() is false for the server (no signed-in user); granting it keeps any future invoker code working.
grant execute on function public.is_admin() to service_role;
