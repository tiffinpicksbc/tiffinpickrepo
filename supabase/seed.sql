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
