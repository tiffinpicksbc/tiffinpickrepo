-- SAMPLE DATA FOR LOCAL DEVELOPMENT ONLY.
-- Loaded by `supabase start` / `supabase db reset` on your machine. It is never
-- pushed to the hosted project (`supabase db push` does not run seed files).
-- All emails use the reserved .invalid domain; every vendor name starts with "SAMPLE".

insert into public.waitlist_students (email, first_name, postal_prefix, campus, diet, cuisines, budget_range)
values
  ('sample-student-1@example.invalid', 'Sample', 'V3W', 'kpu_surrey', 'veg', '{punjabi,north_indian}', '200_300'),
  ('sample-student-2@example.invalid', 'Sample', 'V3W', 'sfu_surrey', 'non_veg', '{punjabi}', '300_400'),
  ('sample-student-3@example.invalid', 'Sample', 'V3S', null, 'jain', '{jain,gujarati}', 'under_200'),
  ('sample-student-4@example.invalid', 'Sample', 'V6T', 'ubc_vancouver', 'halal', '{north_indian}', '300_400'),
  ('sample-student-5@example.invalid', 'Sample', null, 'langara', 'no_preference', '{south_indian}', '200_300'),
  ('sample-student-6@example.invalid', 'Sample', 'V5G', 'bcit_burnaby', 'veg', '{gujarati,south_indian}', '200_300'),
  ('sample-student-7@example.invalid', 'Sample', 'V2S', 'ufv_abbotsford', 'veg', '{punjabi}', 'under_200');

insert into public.waitlist_vendors
  (business_name, contact_name, email, phone, cuisines, delivery_areas, permit_status, permit_authority, already_delivers, daily_capacity)
values
  ('SAMPLE Surrey Home Kitchen', 'Sample Contact', 'sample-vendor-1@example.invalid', '+16045550101',
   '{punjabi,north_indian}', '{Surrey,V3W,V3S}', 'yes', 'fraser_health', true, 60),
  ('SAMPLE Vancouver Tiffins', 'Sample Contact', 'sample-vendor-2@example.invalid', '+16045550102',
   '{gujarati,jain}', '{Vancouver,V6T}', 'in_progress', 'vancouver_coastal_health', false, 25);
