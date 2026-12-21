-- Customers can pick more than one diet (a household may want veg and non-veg meals).
-- Step 1 of 2 (expand): add `diets`, copy existing answers, count demand from it. The old `diet` column stays
-- until the new site is live, so sign-ups from the old site keep working; a later migration copies anything
-- written in between and drops it. No diet ticked means no preference.

alter table public.waitlist_students
  add column diets text[] not null default '{}'
    check (diets <@ array['veg', 'non_veg', 'jain', 'halal'] and cardinality(diets) <= 4);

update public.waitlist_students
  set diets = array[diet]
  where diet <> 'no_preference';

comment on column public.waitlist_students.diet is
  'Deprecated: replaced by diets. Dropped once the site writes diets.';

-- Someone who ticks two diets counts once under each.
create or replace view public.student_demand_by_diet with (security_invoker = on) as
  select coalesce(d.diet, 'no_preference') as diet, count(*)::int as students
  from public.waitlist_students s
  left join lateral unnest(s.diets) as d(diet) on true
  where s.deleted_at is null
  group by 1;
