-- Phase 2, milestone 1b: kitchen sign-up, permit documents and admin review.
--
-- A kitchen owner signs in, creates their kitchen (status 'draft'), uploads their health operating permit and
-- FOODSAFE certificate to a private bucket, accepts the vendor agreement (DRAFT text) and submits it. An admin
-- reviews each document, then approves, rejects, suspends or removes the kitchen. "Permit checked" is set only
-- by approval, and only when an accepted, unexpired health permit and FOODSAFE certificate are on file.

-- ---------------------------------------------------------------------------
-- More kitchen columns.
-- ---------------------------------------------------------------------------

alter table public.vendors
  add column about text check (char_length(about) <= 1000),
  add column agreement_version text,
  add column agreement_accepted_at timestamptz,
  add column submitted_at timestamptz,
  add column review_note text check (char_length(review_note) <= 1000),
  add column reviewed_at timestamptz,
  add column reviewed_by uuid references auth.users (id) on delete set null,
  add column permit_checked_at timestamptz,
  add column permit_checked_by uuid references auth.users (id) on delete set null,
  add column permit_expires_on date,
  add column stripe_account_id text unique,
  add column payouts_enabled boolean not null default false,
  add constraint vendors_approved_needs_permit_check
    check (status <> 'approved' or (permit_checked_at is not null and permit_expires_on is not null));

comment on column public.vendors.permit_checked_at is
  'Set when an admin approved the kitchen after accepting its health permit and FOODSAFE documents. '
  'Drives the "Permit checked" label. Never means "inspected".';

-- Owners edit their own profile columns. Status, terms, review and Stripe columns stay with admins and the
-- server: guard_vendor_admin_columns() refuses them, and they are not granted here.
grant update (business_name, base_city, phone, about) on public.vendors to authenticated;

create policy "Kitchen owners update their own kitchen"
  on public.vendors for update to authenticated
  using (owner_id = (select auth.uid()) and deleted_at is null and status in ('draft', 'submitted', 'approved', 'rejected'))
  with check (owner_id = (select auth.uid()));

-- The guard now also covers the review, permit and Stripe columns. It checks the database role running the
-- update rather than the signed-in user: direct updates from the app run as "authenticated", while the
-- SECURITY DEFINER functions below (submit, review) run as their owner and enforce their own rules.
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

-- ---------------------------------------------------------------------------
-- Documents.
-- ---------------------------------------------------------------------------

create type public.document_kind as enum ('health_permit', 'foodsafe', 'other');
create type public.document_status as enum ('pending', 'accepted', 'rejected');

create table public.vendor_documents (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  kind public.document_kind not null,
  -- Object path in the private "vendor-documents" bucket: <vendor_id>/<random>.<ext>
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 200),
  expires_on date,
  status public.document_status not null default 'pending',
  review_note text check (char_length(review_note) <= 500),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (storage_path like vendor_id::text || '/%')
);

create index vendor_documents_vendor_idx on public.vendor_documents (vendor_id);

alter table public.vendor_documents enable row level security;

create function public.owns_vendor(p_vendor uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.vendors where id = p_vendor and owner_id = (select auth.uid()) and deleted_at is null
  );
$$;

revoke execute on function public.owns_vendor(uuid) from public, anon;
grant execute on function public.owns_vendor(uuid) to authenticated;

create policy "Kitchen owners read their documents"
  on public.vendor_documents for select to authenticated
  using ((select public.owns_vendor(vendor_id)));

create policy "Kitchen owners add documents"
  on public.vendor_documents for insert to authenticated
  with check ((select public.owns_vendor(vendor_id)) and status = 'pending');

create policy "Kitchen owners remove documents not yet accepted"
  on public.vendor_documents for delete to authenticated
  using ((select public.owns_vendor(vendor_id)) and status <> 'accepted');

create policy "Admins read all documents"
  on public.vendor_documents for select to authenticated
  using ((select public.is_admin()));

create policy "Admins review documents"
  on public.vendor_documents for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()) and reviewed_by = (select auth.uid()));

grant select, delete on public.vendor_documents to authenticated;
grant insert (vendor_id, kind, storage_path, file_name, expires_on) on public.vendor_documents to authenticated;
grant update (status, review_note, reviewed_at, reviewed_by, expires_on) on public.vendor_documents to authenticated;
grant select, insert, update, delete on public.vendor_documents to service_role;

-- ---------------------------------------------------------------------------
-- Private storage bucket for documents. Read through short-lived signed URLs only.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vendor-documents', 'vendor-documents', false, 10485760,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic']);

create policy "Kitchen owners upload into their own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'vendor-documents'
    and (select public.owns_vendor(((storage.foldername(name))[1])::uuid))
  );

create policy "Kitchen owners read their own files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'vendor-documents'
    and (select public.owns_vendor(((storage.foldername(name))[1])::uuid))
  );

create policy "Kitchen owners delete their own files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'vendor-documents'
    and (select public.owns_vendor(((storage.foldername(name))[1])::uuid))
  );

create policy "Admins read kitchen documents"
  on storage.objects for select to authenticated
  using (bucket_id = 'vendor-documents' and (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Actions, as functions so the rules live in the database and are tested there.
-- ---------------------------------------------------------------------------

-- Creates the signed-in user's kitchen (one per account) and makes them a vendor.
create function public.create_my_kitchen(p_business_name text, p_base_city text, p_phone text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where id = v_uid and role = 'admin') then
    raise exception 'Admin accounts cannot own a kitchen' using errcode = '42501';
  end if;
  insert into public.vendors (owner_id, business_name, base_city, phone)
  values (v_uid, p_business_name, p_base_city, p_phone)
  returning id into v_id;
  update public.profiles set role = 'vendor', updated_at = now() where id = v_uid;
  return v_id;
end;
$$;

-- Records that the owner accepted a given version of the vendor agreement.
create function public.accept_vendor_agreement(p_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.vendors
  set agreement_version = p_version, agreement_accepted_at = now(), updated_at = now()
  where owner_id = (select auth.uid()) and deleted_at is null;
  if not found then
    raise exception 'No kitchen for this account' using errcode = '42501';
  end if;
end;
$$;

-- Sends the owner's kitchen for review once the agreement is accepted and both required documents are in.
create function public.submit_my_kitchen()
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
  if not exists (select 1 from public.vendor_documents where vendor_id = v.id and kind = 'health_permit' and status <> 'rejected')
     or not exists (select 1 from public.vendor_documents where vendor_id = v.id and kind = 'foodsafe' and status <> 'rejected') then
    raise exception 'Upload your health permit and FOODSAFE certificate first' using errcode = 'P0001';
  end if;
  update public.vendors set status = 'submitted', submitted_at = now(), updated_at = now() where id = v.id;
end;
$$;

-- Admin decision on a kitchen. Approval needs an accepted, unexpired health permit and FOODSAFE certificate;
-- it records who checked the permit and when it expires (the earliest accepted permit expiry).
create function public.review_kitchen(p_vendor uuid, p_decision public.vendor_status, p_note text)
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

-- True when a kitchen may be shown to customers and take orders.
create function public.vendor_is_live(v public.vendors)
returns boolean
language sql
stable
set search_path = ''
as $$
  select v.status = 'approved'
     and v.deleted_at is null
     and v.permit_checked_at is not null
     and v.permit_expires_on >= current_date
     and v.payouts_enabled;
$$;

revoke execute on function public.create_my_kitchen(text, text, text) from public, anon;
revoke execute on function public.accept_vendor_agreement(text) from public, anon;
revoke execute on function public.submit_my_kitchen() from public, anon;
revoke execute on function public.review_kitchen(uuid, public.vendor_status, text) from public, anon;
grant execute on function public.create_my_kitchen(text, text, text) to authenticated;
grant execute on function public.accept_vendor_agreement(text) to authenticated;
grant execute on function public.submit_my_kitchen() to authenticated;
grant execute on function public.review_kitchen(uuid, public.vendor_status, text) to authenticated;
grant execute on function public.vendor_is_live(public.vendors) to anon, authenticated, service_role;
