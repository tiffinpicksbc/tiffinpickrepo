-- Step 2 of 2 (contract) for multiple diets. The site now writes `diets`; copy any answer the old site
-- wrote to `diet` while the change rolled out, then drop the old column.

update public.waitlist_students
  set diets = array[diet]
  where diets = '{}' and diet <> 'no_preference';

alter table public.waitlist_students drop column diet;
