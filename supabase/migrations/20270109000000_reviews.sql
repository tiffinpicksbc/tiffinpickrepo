-- Milestone 6: reviews. A customer reviews an order once, after at least one of its meals was delivered: taste,
-- portion and on-time from 1 to 5, and an optional comment. Reviews are public on the kitchen's page without the
-- customer's name (privacy): only the city and month. Admins can hide a review that breaks the rules (audited);
-- kitchens read their own reviews.

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete restrict,
  vendor_id uuid not null references public.vendors (id) on delete restrict,
  customer_id uuid not null references auth.users (id) on delete restrict,
  taste smallint not null check (taste between 1 and 5),
  portion smallint not null check (portion between 1 and 5),
  on_time smallint not null check (on_time between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  city text not null,
  hidden_at timestamptz,
  hidden_reason text check (char_length(hidden_reason) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reviews_vendor_idx on public.reviews (vendor_id, created_at desc) where hidden_at is null;

alter table public.reviews enable row level security;

create policy "Customers read their own reviews"
  on public.reviews for select to authenticated
  using (customer_id = (select auth.uid()));
create policy "Kitchens read their reviews"
  on public.reviews for select to authenticated
  using ((select public.owns_vendor(vendor_id)));
create policy "Admins read all reviews"
  on public.reviews for select to authenticated
  using ((select public.is_admin()));

revoke all on public.reviews from anon, authenticated;
grant select on public.reviews to authenticated;
grant select on public.reviews to service_role;

-- Customer: write or update the review of one of their orders, once a meal of it was delivered.
create function public.review_my_order(
  p_order uuid, p_taste integer, p_portion integer, p_on_time integer, p_comment text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  v_id uuid;
begin
  select * into o from public.orders where id = p_order;
  if not found or o.customer_id is distinct from (select auth.uid()) then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.deliveries where order_id = o.id and status = 'delivered') then
    raise exception 'You can review an order once a meal has been delivered.' using errcode = 'P0001';
  end if;
  if p_taste not between 1 and 5 or p_portion not between 1 and 5 or p_on_time not between 1 and 5 then
    raise exception 'Please rate each from 1 to 5.' using errcode = 'P0001';
  end if;
  insert into public.reviews (order_id, vendor_id, customer_id, taste, portion, on_time, comment, city)
  values (o.id, o.vendor_id, o.customer_id, p_taste, p_portion, p_on_time, nullif(trim(p_comment), ''),
          o.delivery_city)
  on conflict (order_id) do update
    set taste = excluded.taste, portion = excluded.portion, on_time = excluded.on_time,
        comment = excluded.comment, updated_at = now()
  returning id into v_id;
  return v_id;
end;
$$;

-- Admin: hide (with a reason) or show again a review. Audited.
create function public.set_review_hidden(p_review uuid, p_hidden boolean, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if p_hidden and char_length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Say why the review is hidden.' using errcode = 'P0001';
  end if;
  update public.reviews
  set hidden_at = case when p_hidden then now() end,
      hidden_reason = case when p_hidden then trim(p_reason) end
  where id = p_review;
  if not found then raise exception 'Review not found' using errcode = 'P0002'; end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values ((select auth.uid()), case when p_hidden then 'review.hidden' else 'review.shown' end, 'reviews',
          p_review::text, jsonb_build_object('reason', p_reason));
end;
$$;

-- Anyone: ratings of listed kitchens (for browse), and one listed kitchen's visible reviews. No customer names.
create function public.kitchen_ratings()
returns table (slug text, reviews integer, taste numeric, portion numeric, on_time numeric, overall numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select v.slug, count(*)::integer,
         round(avg(r.taste), 1), round(avg(r.portion), 1), round(avg(r.on_time), 1),
         round(avg((r.taste + r.portion + r.on_time) / 3.0), 1)
  from public.reviews r
  join public.vendors v on v.id = r.vendor_id
  where r.hidden_at is null and public.vendor_is_listed(v)
  group by v.slug;
$$;

create function public.kitchen_reviews(p_slug text)
returns table (taste smallint, portion smallint, on_time smallint, comment text, city text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.taste, r.portion, r.on_time, r.comment, r.city, r.created_at
  from public.reviews r
  join public.vendors v on v.id = r.vendor_id
  where v.slug = p_slug and r.hidden_at is null and public.vendor_is_listed(v)
  order by r.created_at desc
  limit 50;
$$;

revoke execute on function public.review_my_order(uuid, integer, integer, integer, text) from public, anon;
revoke execute on function public.set_review_hidden(uuid, boolean, text) from public, anon;
revoke execute on function public.kitchen_ratings() from public;
revoke execute on function public.kitchen_reviews(text) from public;
grant execute on function public.review_my_order(uuid, integer, integer, integer, text) to authenticated;
grant execute on function public.set_review_hidden(uuid, boolean, text) to authenticated;
grant execute on function public.kitchen_ratings() to anon, authenticated;
grant execute on function public.kitchen_reviews(text) to anon, authenticated;
