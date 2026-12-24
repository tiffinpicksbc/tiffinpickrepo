-- Finding customers (founder, 2026-12-23): places where students and other customers gather, such as student unions,
-- campus clubs, Facebook groups and housing groups, for the founder to contact or post in personally. Groups and
-- organisations only, never individual people: privacy law (PIPEDA, BC PIPA) and CASL don't let us collect people's
-- details or email them without consent. We keep the group's public name and link, nothing about its members.
create table public.customer_communities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  kind text not null check (kind in ('student_group', 'facebook_group', 'housing_group', 'campus_page',
                                     'community_org', 'other')),
  link text not null check (link ~ '^https?://' and char_length(link) <= 500),
  link_key text generated always as (lower(regexp_replace(link, '^https?://(www\.)?|/+$|[?#].*$', '', 'g'))) stored,
  city text references public.service_cities (city),
  campus text check (char_length(campus) <= 60),
  status text not null default 'to_contact'
    check (status in ('to_contact', 'contacted', 'posted', 'declined', 'not_a_fit')),
  notes text check (char_length(notes) <= 1000),
  found_by text not null default 'admin' check (found_by in ('admin', 'search')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index customer_communities_link_key on public.customer_communities (link_key);
create index customer_communities_city_idx on public.customer_communities (city);
create trigger customer_communities_touch before update on public.customer_communities
  for each row execute function public.touch_updated_at();
alter table public.customer_communities enable row level security;
grant select on public.customer_communities to authenticated;
grant select on public.customer_communities to service_role;
create policy customer_communities_admin_read on public.customer_communities
  for select to authenticated using (public.is_admin());

-- Each "Find more" search, so the next press picks the places searched longest ago and the monthly cap holds.
create table public.community_searches (
  id bigint generated always as identity primary key,
  place text not null check (char_length(place) <= 60),
  searches integer not null check (searches between 0 and 10),
  results integer not null check (results >= 0),
  added integer not null check (added >= 0),
  searched_by uuid references auth.users (id) on delete set null,
  searched_at timestamptz not null default now()
);
create index community_searches_place_idx on public.community_searches (place, searched_at desc);
alter table public.community_searches enable row level security;
grant select on public.community_searches to authenticated;
grant select on public.community_searches to service_role;
create policy community_searches_admin_read on public.community_searches
  for select to authenticated using (public.is_admin());

-- Adds one community from a link the admin pasted. Returns its id, or null if that link is already on the list.
create function public.add_community(
  p_name text,
  p_kind text,
  p_link text,
  p_city text default null,
  p_campus text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only admins can add communities' using errcode = '42501';
  end if;
  insert into public.customer_communities (name, kind, link, city, campus, found_by)
  values (btrim(p_name), p_kind, btrim(p_link), nullif(p_city, ''), nullif(btrim(coalesce(p_campus, '')), ''), 'admin')
  on conflict (link_key) do nothing
  returning id into v_id;
  if v_id is not null then
    insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
    values (auth.uid(), 'add_community', 'customer_communities', v_id::text, jsonb_build_object('kind', p_kind));
  end if;
  return v_id;
end;
$$;
revoke execute on function public.add_community(text, text, text, text, text) from public, anon;
grant execute on function public.add_community(text, text, text, text, text) to authenticated;

-- "Find more": records the search and adds what it found ([{name, kind, link, city, campus}]), skipping links
-- already listed. Returns how many were added.
create function public.add_found_communities(p_place text, p_searches integer, p_results integer, p_found jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_added integer;
begin
  if not public.is_admin() then
    raise exception 'Only admins can add communities' using errcode = '42501';
  end if;
  with added as (
    insert into public.customer_communities (name, kind, link, city, campus, found_by)
    select left(btrim(f->>'name'), 120), f->>'kind', f->>'link',
           (select c.city from public.service_cities c where c.city = f->>'city'),
           nullif(left(btrim(coalesce(f->>'campus', '')), 60), ''), 'search'
      from jsonb_array_elements(coalesce(p_found, '[]'::jsonb)) f
     where coalesce(btrim(f->>'name'), '') <> '' and f->>'link' ~ '^https?://'
    on conflict (link_key) do nothing
    returning id
  )
  select count(*)::integer into v_added from added;
  insert into public.community_searches (place, searches, results, added, searched_by)
  values (left(p_place, 60), p_searches, p_results, v_added, auth.uid());
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (auth.uid(), 'add_found_communities', 'customer_communities', null,
          jsonb_build_object('place', p_place, 'added', v_added));
  return v_added;
end;
$$;
revoke execute on function public.add_found_communities(text, integer, integer, jsonb) from public, anon;
grant execute on function public.add_found_communities(text, integer, integer, jsonb) to authenticated;

create function public.set_community_status(p_id uuid, p_status text, p_notes text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can update communities' using errcode = '42501';
  end if;
  update public.customer_communities
     set status = p_status, notes = nullif(btrim(coalesce(p_notes, '')), '')
   where id = p_id;
  if not found then
    raise exception 'Community not found' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (auth.uid(), 'set_community_status', 'customer_communities', p_id::text,
          jsonb_build_object('status', p_status));
end;
$$;
revoke execute on function public.set_community_status(uuid, text, text) from public, anon;
grant execute on function public.set_community_status(uuid, text, text) to authenticated;
