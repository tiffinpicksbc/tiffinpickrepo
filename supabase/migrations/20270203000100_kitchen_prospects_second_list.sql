-- More kitchen prospects (founder, 2026-12-23: "there should be more"), from a second round of public web searches.
-- Same rules as 20270202000100: business details only, city, no street addresses or owners' names.

insert into public.kitchen_prospects
  (name, kind, base_city, serves, areas_note, website, instagram, phone, cuisine, price_note, source_url, checked_on)
values
  ('Taste Punjab Da', 'tiffin_service', 'surrey', array['surrey']::text[], null, 'https://www.tastepunjabda.ca/', null, null, 'Punjabi, for students and families', '$170 to $255 a month', 'https://www.tastepunjabda.ca/', date '2026-12-23'),
  ('Punjabi Tiffin Surrey', 'tiffin_service', 'surrey', array['surrey']::text[], 'Facebook page only', null, null, null, 'Punjabi', 'From $180 a month', 'https://www.facebook.com/punjabitiffinsurrey/', date '2026-12-23'),
  ('TiffinTale', 'tiffin_service', 'surrey', array['surrey','vancouver']::text[], 'Fleetwood, Newton; Monday to Friday', 'https://tiffintale.ca/', null, null, 'Pure vegetarian; basic and deluxe tiffins', null, 'https://tiffintale.ca/', date '2026-12-23'),
  ('Apna Tiffin', 'tiffin_service', 'surrey', array['surrey']::text[], 'Facebook page only', null, null, null, null, null, 'https://www.facebook.com/ApnaTiffinPrep/', date '2026-12-23'),
  ('Khanapeena Lounge', 'restaurant', 'vancouver', array['vancouver']::text[], null, 'https://khanapeenalounge.com/tiffin-service-vancouver/', null, null, 'Veg and non-veg; South Indian (dosa, idli) and Punjabi', 'From $200 a month', 'https://khanapeenalounge.com/tiffin-service-vancouver/', date '2026-12-23'),
  ('Satluj Foods', 'tiffin_service', 'surrey', array['delta','langley_city','langley_township','surrey']::text[], 'Maple Ridge and Mission listed as opening soon', 'https://satlujfoods.com/', null, null, 'Pure vegetarian Punjabi, desi ghee', '$320 per 4 weeks', 'https://satlujfoods.com/refer', date '2026-12-23'),
  ('Comfort and Curry', 'tiffin_service', 'maple_ridge', array['maple_ridge']::text[], 'TikTok only; weekdays', null, null, null, 'Dal, sabzi, roti, rice', '$250 a month', 'https://www.tiktok.com/discover/tiffin-service-maple-ridge', date '2026-12-23'),
  ('Home Made Tiffin Abbotsford', 'tiffin_service', 'abbotsford', array['abbotsford','langley_township']::text[], 'Aldergrove', 'https://homemadetiffinabbotsford.com/', null, null, 'Indian and Punjabi', null, 'https://solo.to/homemadetiffins', date '2026-12-23'),
  ('Tiffin Service in Abbotsford', 'tiffin_service', 'abbotsford', array['abbotsford']::text[], 'Facebook page only', null, null, null, null, null, 'https://www.facebook.com/tiffinserviceabbotsford/', date '2026-12-23'),
  ('Gillz Tiffin Service', 'tiffin_service', 'abbotsford', array['abbotsford']::text[], 'Boxed meals, also for truck drivers; pickup and delivery', null, null, '+1 604-217-4122', null, null, 'https://indianbusinesscanada.com/category/indian-tiffin-service/269/abbotsford/29/british-columbia/12/', date '2026-12-23'),
  ('Indian Food Tiffin Service', 'tiffin_service', 'surrey', array['surrey']::text[], 'Facebook page only', null, null, null, 'Dal, sabzi, curd, roti, a weekly sweet', 'From $195 a month', 'https://www.facebook.com/p/Indian-Food-Tiffin-Service-100071407745471/', date '2026-12-23')
on conflict do nothing;

-- Details the second round found for services already listed.
update public.kitchen_prospects
   set phone = coalesce(phone, '+1 604-367-5499'),
       serves = array(select distinct c from unnest(serves || array['burnaby', 'mission', 'new_westminster']) c)
 where name = 'Panjab Tiffin Service';
update public.kitchen_prospects
   set areas_note = coalesce(areas_note || '; ', '') || 'also https://www.meribebe.ca/'
 where name = 'Meri Bebe Tiffin';
