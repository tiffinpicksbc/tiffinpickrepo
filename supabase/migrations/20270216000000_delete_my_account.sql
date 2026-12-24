-- Customers can delete their account (founder, 2026-12-24: "option should be there for customer to delete my account").
--
-- What goes: the customer's details (waitlist_students), credits, referral code and referrals (theirs, and any that
-- name their email), places on kitchen waitlists, open catering requests, photos they attached to problems, and the
-- login itself. What stays, without anything that identifies them: past orders (kept for tax records and kitchen
-- payouts), their meals, problems and reviews (reviews were already public without names). An order's name, phone,
-- address, delivery notes and gift details are wiped.
--
-- Refused while a plan is still running (awaiting the kitchen, active or paused): the customer cancels it or lets it
-- finish first, so a kitchen never cooks for someone who no longer exists. Kitchen owners and admins are refused too:
-- they write to hello@ (a kitchen has payouts, contracts and permits to close properly).

-- Rows that outlive the account keep no link to it.
alter table public.orders alter column customer_id drop not null;
alter table public.orders drop constraint orders_customer_id_fkey;
alter table public.orders
  add constraint orders_customer_id_fkey foreign key (customer_id) references auth.users (id) on delete set null;
alter table public.orders alter column delivery_phone drop not null;

alter table public.issues alter column customer_id drop not null;
alter table public.issues drop constraint issues_customer_id_fkey;
alter table public.issues
  add constraint issues_customer_id_fkey foreign key (customer_id) references auth.users (id) on delete set null;

alter table public.reviews alter column customer_id drop not null;
alter table public.reviews drop constraint reviews_customer_id_fkey;
alter table public.reviews
  add constraint reviews_customer_id_fkey foreign key (customer_id) references auth.users (id) on delete set null;

alter table public.catering_requests alter column customer_id drop not null;
alter table public.catering_requests drop constraint catering_requests_customer_id_fkey;
alter table public.catering_requests
  add constraint catering_requests_customer_id_fkey
  foreign key (customer_id) references auth.users (id) on delete set null;

-- Clears everything the customer's account holds and returns the problem photos for the server to delete from
-- Storage. The server then deletes the login (auth.admin.deleteUser), which removes credits, referral codes and
-- waitlist places (cascade) and unlinks orders, problems, reviews and catering requests (set null).
create function public.delete_my_account()
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_photos text[];
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where id = v_uid and role <> 'customer')
     or exists (select 1 from public.vendors where owner_id = v_uid) then
    raise exception 'Kitchen and admin accounts are closed by emailing hello@tiffinpicks.ca'
      using errcode = 'P0001', hint = 'not_customer';
  end if;
  if exists (
    select 1 from public.orders
    where customer_id = v_uid and status in ('awaiting_kitchen', 'active', 'paused')
  ) then
    raise exception 'Cancel or finish your current plans first' using errcode = 'P0001', hint = 'open_orders';
  end if;

  select lower(email) into v_email from auth.users where id = v_uid;

  -- Past and unpaid orders: keep the money, lose the person.
  update public.orders
  set customer_name = 'Deleted customer',
      delivery_phone = null,
      delivery_address = 'Removed at the customer''s request',
      delivery_notes = null,
      gift_from = case when is_gift then 'Deleted customer' end,
      gift_email = null,
      gift_message = null
  where customer_id = v_uid;

  select coalesce(array_agg(photo_path), '{}') into v_photos
  from public.issues where customer_id = v_uid and photo_path is not null;
  update public.issues set photo_path = null where customer_id = v_uid and photo_path is not null;

  update public.catering_requests set status = 'closed', closed_at = now()
  where customer_id = v_uid and status = 'open';

  if v_email is not null then
    delete from public.waitlist_students where lower(email) = v_email;
    delete from public.referrals where lower(referred_email) = v_email;
  end if;

  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (null, 'delete_my_account', 'auth.users', v_uid::text, '{}'::jsonb);

  return v_photos;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;
