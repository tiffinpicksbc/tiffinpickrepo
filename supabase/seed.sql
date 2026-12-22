-- SAMPLE DATA FOR LOCAL DEVELOPMENT ONLY.
-- Loaded by `supabase start` / `supabase db reset` on your machine. It is never
-- pushed to the hosted project (`supabase db push` does not run seed files).
-- All emails use the reserved .invalid domain; every vendor name starts with "SAMPLE".

insert into public.waitlist_students (email, city, campus, diets)
values
  ('sample-student-1@example.invalid', 'surrey', 'kpu_surrey', '{veg}'),
  ('sample-student-2@example.invalid', 'surrey', 'sfu_surrey', '{veg,non_veg}'),
  ('sample-student-3@example.invalid', 'surrey', null, '{jain}'),
  ('sample-student-4@example.invalid', 'ubc_uel', 'ubc_vancouver', '{halal}'),
  ('sample-student-5@example.invalid', 'vancouver', 'langara', '{}'),
  ('sample-student-6@example.invalid', 'burnaby', 'bcit_burnaby', '{veg}'),
  ('sample-student-7@example.invalid', 'abbotsford', null, '{veg}');

insert into public.waitlist_vendors
  (business_name, contact_name, email, phone, city, delivery_areas, permit_status)
values
  ('SAMPLE Surrey Home Kitchen', 'Sample Contact', 'sample-vendor-1@example.invalid', '+16045550101',
   'surrey', '{surrey,delta,langley_city}', 'yes'),
  ('SAMPLE Vancouver Tiffins', 'Sample Contact', 'sample-vendor-2@example.invalid', '+16045550102',
   'vancouver', '{vancouver,ubc_uel,burnaby}', 'in_progress');

-- SAMPLE kitchens (Phase 2). Owner accounts use the reserved .invalid domain and cannot sign in.
insert into auth.users (id, aud, role, email, instance_id)
values
  ('00000000-0000-4000-8000-00000000a001', 'authenticated', 'authenticated', 'sample-kitchen-1@example.invalid',
   '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-00000000a002', 'authenticated', 'authenticated', 'sample-kitchen-2@example.invalid',
   '00000000-0000-0000-0000-000000000000');

update public.profiles set role = 'vendor'
where id in ('00000000-0000-4000-8000-00000000a001', '00000000-0000-4000-8000-00000000a002');

insert into public.vendors
  (owner_id, business_name, base_city, phone, status, commission_bps, terms_note,
   permit_checked_at, permit_expires_on, agreement_version, agreement_accepted_at, submitted_at, first_approved_at)
values
  ('00000000-0000-4000-8000-00000000a001', 'SAMPLE Surrey Home Kitchen', 'surrey', '+16045550101', 'approved',
   null, null, now(), current_date + 365, 'draft-2026-12-22', now(), now(), now()),
  ('00000000-0000-4000-8000-00000000a002', 'SAMPLE Vancouver Tiffins', 'vancouver', '+16045550102', 'submitted',
   1000, 'SAMPLE: launch offer, 10% for the first three months', null, null, 'draft-2026-12-22', now(), now(), null);
