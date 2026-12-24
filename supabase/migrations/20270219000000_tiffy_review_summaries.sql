-- Tiffy review summaries (founder, 2026-12-24: "yes build what all you suggested"). One short line written by Tiffy
-- from a kitchen's own visible reviews, made by the daily `review-summaries` job and shown on the kitchen page as
-- Tiffy's summary. Only the server writes it; the public reads it through kitchen_review_summary().
create table public.kitchen_review_summaries (
  vendor_id uuid primary key references public.vendors (id) on delete cascade,
  summary text not null check (char_length(summary) between 10 and 300),
  -- The visible written reviews it was made from, so the job knows when it is out of date.
  review_count integer not null check (review_count > 0),
  latest_review_at timestamptz not null,
  made_at timestamptz not null default now()
);
alter table public.kitchen_review_summaries enable row level security;
grant select, insert, update, delete on public.kitchen_review_summaries to service_role;
-- No policies: signed-in users and visitors read it only through kitchen_review_summary().

-- Hiding a review (or showing it again) drops the summary at once, so hidden words never stay on the page. The job
-- writes a new one.
create function public.drop_review_summary() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.kitchen_review_summaries where vendor_id = new.vendor_id;
  return null;
end;
$$;
revoke execute on function public.drop_review_summary() from public, anon, authenticated;

create trigger reviews_drop_summary
after update of hidden_at, comment on public.reviews
for each row when (old.hidden_at is distinct from new.hidden_at or old.comment is distinct from new.comment)
execute function public.drop_review_summary();

-- The summary of a listed kitchen, for its public page.
create function public.kitchen_review_summary(p_slug text)
returns table (summary text, review_count integer)
language sql stable security definer set search_path = '' as $$
  select s.summary, s.review_count
  from public.kitchen_review_summaries s
  join public.vendors v on v.id = s.vendor_id
  where v.slug = p_slug and public.vendor_is_listed(v);
$$;
revoke execute on function public.kitchen_review_summary(text) from public;
grant execute on function public.kitchen_review_summary(text) to anon, authenticated, service_role;
