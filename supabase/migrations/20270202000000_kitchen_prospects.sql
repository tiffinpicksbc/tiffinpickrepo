-- Kitchen prospects (founder, 2026-12-23): tiffin services and restaurants with tiffin plans that we found in public
-- sources and may invite to join. Admin-only: they have not joined and nobody has checked their permits, so they are
-- never listed, ordered from or shown by name. The public sees only how many deliver to each city
-- (prospect_city_counts()). City only: no street addresses (most run from home) and no owners' names.

create table public.kitchen_prospects (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 120),
  kind text not null check (kind in ('tiffin_service', 'restaurant')),
  base_city text references public.service_cities (city),
  -- service cities they say they deliver to, as our city values; neighbourhoods and anything else go in areas_note
  serves text[] not null default '{}',
  areas_note text,
  website text,
  instagram text,
  phone text,
  email text,
  cuisine text,
  price_note text,
  source_url text not null,
  checked_on date not null,
  status text not null default 'not_contacted'
    check (status in ('not_contacted', 'contacted', 'interested', 'joined', 'declined', 'do_not_contact')),
  notes text check (notes is null or char_length(notes) <= 1000),
  -- "Check for updates": what the server last read from their website, for an admin to review and apply
  latest_check jsonb,
  latest_check_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index kitchen_prospects_base_city_idx on public.kitchen_prospects (base_city);

-- Security definer: is_service_city() may not be granted to whoever writes the row (see
-- 20270201000000_server_can_save_kitchen_payouts).
create or replace function public.check_prospect_serves()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from unnest(new.serves) c where not public.is_service_city(c)) then
    raise exception 'serves must list service cities only' using errcode = '23514';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function public.check_prospect_serves() from public, anon, authenticated;

create trigger kitchen_prospects_check before insert or update on public.kitchen_prospects
  for each row execute function public.check_prospect_serves();

alter table public.kitchen_prospects enable row level security;
grant select on public.kitchen_prospects to authenticated;
create policy "admins read prospects" on public.kitchen_prospects
  for select to authenticated using ((select public.is_admin()));

-- Admins record outreach through this function only, and every change is audited.
create or replace function public.set_prospect_status(p_id uuid, p_status text, p_notes text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if not public.is_admin() then
    raise exception 'Only admins can update prospects' using errcode = '42501';
  end if;
  update public.kitchen_prospects
     set status = p_status, notes = nullif(btrim(coalesce(p_notes, '')), '')
   where id = p_id;
  if not found then
    raise exception 'Prospect not found' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (v_uid, 'set_prospect_status', 'kitchen_prospects', p_id::text, jsonb_build_object('status', p_status));
end;
$$;
revoke execute on function public.set_prospect_status(uuid, text, text) from public, anon;
grant execute on function public.set_prospect_status(uuid, text, text) to authenticated;

-- Public (founder: "show just the count"): how many services we found that deliver to each city. Never names or
-- contacts. Left out: those that declined or asked not to be contacted, and those that joined (they are listed).
create or replace function public.prospect_city_counts()
returns table (city text, services integer)
language sql
stable
security definer
set search_path = ''
as $$
  select c, count(*)::integer
    from public.kitchen_prospects p, unnest(p.serves) c
   where p.status not in ('declined', 'do_not_contact', 'joined')
   group by c;
$$;
revoke execute on function public.prospect_city_counts() from public;
grant execute on function public.prospect_city_counts() to anon, authenticated;

-- "Check for updates" (founder, 2026-12-23): the server reads the provider's own website and stores what it found;
-- nothing changes until an admin applies it.
create or replace function public.record_prospect_check(p_id uuid, p_found jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can check prospects' using errcode = '42501';
  end if;
  update public.kitchen_prospects set latest_check = p_found, latest_check_at = now() where id = p_id;
  if not found then
    raise exception 'Prospect not found' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.record_prospect_check(uuid, jsonb) from public, anon;
grant execute on function public.record_prospect_check(uuid, jsonb) to authenticated;

-- Applies what the last check found: phone and email if it found any, the service cities it saw added to the list,
-- and today as the date checked. Audited.
create or replace function public.apply_prospect_check(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_found jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only admins can update prospects' using errcode = '42501';
  end if;
  select latest_check into v_found from public.kitchen_prospects where id = p_id;
  if v_found is null or v_found ? 'error' then
    raise exception 'Nothing to apply' using errcode = '22023';
  end if;
  update public.kitchen_prospects p
     set phone = coalesce(v_found ->> 'phone', p.phone),
         email = coalesce(v_found ->> 'email', p.email),
         serves = (select coalesce(array_agg(distinct c order by c), '{}')
                     from unnest(p.serves || coalesce(array(select jsonb_array_elements_text(v_found -> 'serves')), '{}')) c
                    where public.is_service_city(c)),
         checked_on = (now() at time zone 'America/Vancouver')::date
   where p.id = p_id;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (auth.uid(), 'apply_prospect_check', 'kitchen_prospects', p_id::text, v_found);
end;
$$;
revoke execute on function public.apply_prospect_check(uuid) from public, anon;
grant execute on function public.apply_prospect_check(uuid) to authenticated;
