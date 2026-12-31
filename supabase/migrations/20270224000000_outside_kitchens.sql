-- Kitchens not on Tiffin Picks yet (founder, 2026-12-31: "We will show kitchens but show not on-boarded yet. And give
-- option on screen for customer to ask the kitchen to onboard on tiffin picks"). A daily copy of Clever Puffin's
-- Tiffin Finder list (https://cleverpuffin.ca/api/tiffin?list), our sister site, which reads each kitchen's own
-- website. They have not joined and nobody here checked their permits: shown as "Not on Tiffin Picks yet", never
-- "permit checked", never ordered from. Customers can save them, ask them to join, and get price alerts.

create table public.outside_kitchens (
  -- Clever Puffin's own id (stable; not every kitchen has a website)
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{0,99}$'),
  name text not null check (char_length(name) between 2 and 120),
  town text check (town is null or char_length(town) <= 60),
  city text references public.service_cities (city),
  -- our cities they say they deliver to (their own town when they name none), for matching
  serves text[] not null default '{}',
  -- every town name they name, as place keys, for customers in towns outside our cities
  towns text[] not null default '{}',
  delivers_to text[] not null default '{}',
  phone text check (phone is null or phone ~ '^[2-9][0-9]{2}-[2-9][0-9]{2}-[0-9]{4}$'),
  website text check (website is null or website ~ '^https?://'),
  delivery_note text check (delivery_note is null or char_length(delivery_note) <= 160),
  note text check (note is null or char_length(note) <= 300),
  -- [{name, per, price_cents, food, box, meals, days}], prices from their own website as Clever Puffin read them
  plans jsonb not null default '[]' check (jsonb_typeof(plans) = 'array'),
  checked_on date,
  synced_at timestamptz not null default now(),
  -- gone from the list: hidden from browse; saves stay so customers see it went
  removed_at timestamptz,
  created_at timestamptz not null default now()
);

create index outside_kitchens_city_idx on public.outside_kitchens (city);

create or replace function public.check_outside_kitchen_serves()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from unnest(new.serves) c where not public.is_service_city(c)) then
    raise exception 'serves must list service cities only' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_outside_kitchen_serves() from public, anon, authenticated;

create trigger outside_kitchens_check before insert or update on public.outside_kitchens
  for each row execute function public.check_outside_kitchen_serves();

alter table public.outside_kitchens enable row level security;
grant select on public.outside_kitchens to authenticated;
grant select, insert, update on public.outside_kitchens to service_role;
create policy "admins read outside kitchens" on public.outside_kitchens
  for select to authenticated using ((select public.is_admin()));

-- Saved kitchens and "ask them to join": one row per customer and kitchen. Written only through the functions below.
create table public.outside_kitchen_saves (
  customer_id uuid not null references auth.users (id) on delete cascade,
  kitchen_id text not null references public.outside_kitchens (id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (customer_id, kitchen_id)
);
create index outside_kitchen_saves_kitchen_idx on public.outside_kitchen_saves (kitchen_id);

create table public.outside_kitchen_requests (
  customer_id uuid not null references auth.users (id) on delete cascade,
  kitchen_id text not null references public.outside_kitchens (id) on delete cascade,
  requested_at timestamptz not null default now(),
  primary key (customer_id, kitchen_id)
);
create index outside_kitchen_requests_kitchen_idx on public.outside_kitchen_requests (kitchen_id);

-- Price alerts by email (CASL): off until the customer ticks the box; the consent text, version and time are kept.
create table public.price_alerts (
  customer_id uuid primary key references auth.users (id) on delete cascade,
  consent_text text not null check (char_length(consent_text) between 10 and 500),
  consent_version text not null check (char_length(consent_version) between 1 and 40),
  consented_at timestamptz not null default now(),
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  stopped_at timestamptz
);

alter table public.outside_kitchen_saves enable row level security;
alter table public.outside_kitchen_requests enable row level security;
alter table public.price_alerts enable row level security;
grant select on public.outside_kitchen_saves, public.outside_kitchen_requests, public.price_alerts to authenticated;
grant select on public.outside_kitchen_saves, public.outside_kitchen_requests, public.price_alerts to service_role;
create policy "customers read their saves" on public.outside_kitchen_saves
  for select to authenticated using (customer_id = (select auth.uid()) or (select public.is_admin()));
create policy "customers read their requests" on public.outside_kitchen_requests
  for select to authenticated using (customer_id = (select auth.uid()) or (select public.is_admin()));
create policy "customers read their price alerts" on public.price_alerts
  for select to authenticated using (customer_id = (select auth.uid()) or (select public.is_admin()));

-- What anyone may see of a kitchen not on Tiffin Picks: what its own website says, and how many people asked for it.
create or replace function public.outside_kitchen_list()
returns table (
  id text, name text, town text, city text, serves text[], towns text[], delivers_to text[], phone text,
  website text, delivery_note text, note text, plans jsonb, checked_on date, requests integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select k.id, k.name, k.town, k.city, k.serves, k.towns, k.delivers_to, k.phone, k.website, k.delivery_note,
         k.note, k.plans, k.checked_on,
         (select count(*)::integer from public.outside_kitchen_requests r where r.kitchen_id = k.id)
    from public.outside_kitchens k
   where k.removed_at is null
   order by k.name;
$$;
revoke execute on function public.outside_kitchen_list() from public, anon, authenticated;
grant execute on function public.outside_kitchen_list() to anon, authenticated, service_role;

create or replace function public.outside_kitchen(p_id text)
returns table (
  id text, name text, town text, city text, serves text[], towns text[], delivers_to text[], phone text,
  website text, delivery_note text, note text, plans jsonb, checked_on date, requests integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.outside_kitchen_list() l where l.id = p_id;
$$;
revoke execute on function public.outside_kitchen(text) from public, anon, authenticated;
grant execute on function public.outside_kitchen(text) to anon, authenticated, service_role;

-- Which kitchens the signed-in customer saved or asked for (for the buttons on browse).
create or replace function public.my_outside_marks()
returns table (kitchen_id text, saved boolean, requested boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select k.id,
         exists (select 1 from public.outside_kitchen_saves s where s.kitchen_id = k.id and s.customer_id = auth.uid()),
         exists (select 1 from public.outside_kitchen_requests r where r.kitchen_id = k.id and r.customer_id = auth.uid())
    from public.outside_kitchens k
   where auth.uid() is not null
     and (exists (select 1 from public.outside_kitchen_saves s where s.kitchen_id = k.id and s.customer_id = auth.uid())
       or exists (select 1 from public.outside_kitchen_requests r where r.kitchen_id = k.id and r.customer_id = auth.uid()));
$$;
revoke execute on function public.my_outside_marks() from public, anon, authenticated;
grant execute on function public.my_outside_marks() to authenticated;

create or replace function public.save_outside_kitchen(p_id text, p_saved boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not p_saved then
    delete from public.outside_kitchen_saves where customer_id = auth.uid() and kitchen_id = p_id;
    return;
  end if;
  if not exists (select 1 from public.outside_kitchens where id = p_id and removed_at is null) then
    raise exception 'Kitchen not found' using errcode = 'P0002';
  end if;
  if (select count(*) from public.outside_kitchen_saves where customer_id = auth.uid()) >= 100 then
    raise exception 'Too many saved kitchens' using errcode = '54000';
  end if;
  insert into public.outside_kitchen_saves (customer_id, kitchen_id) values (auth.uid(), p_id)
    on conflict do nothing;
end;
$$;
revoke execute on function public.save_outside_kitchen(text, boolean) from public, anon, authenticated;
grant execute on function public.save_outside_kitchen(text, boolean) to authenticated;

-- "Ask them to join Tiffin Picks": counted once per customer; returns how many people asked.
create or replace function public.request_outside_kitchen(p_id text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not exists (select 1 from public.outside_kitchens where id = p_id and removed_at is null) then
    raise exception 'Kitchen not found' using errcode = 'P0002';
  end if;
  insert into public.outside_kitchen_requests (customer_id, kitchen_id) values (auth.uid(), p_id)
    on conflict do nothing;
  return (select count(*)::integer from public.outside_kitchen_requests where kitchen_id = p_id);
end;
$$;
revoke execute on function public.request_outside_kitchen(text) from public, anon, authenticated;
grant execute on function public.request_outside_kitchen(text) to authenticated;

-- The signed-in customer's saved kitchens, including ones that left the list (gone = true).
create or replace function public.my_saved_kitchens()
returns table (
  id text, name text, town text, delivers_to text[], phone text, website text, delivery_note text, note text,
  plans jsonb, checked_on date, saved_at timestamptz, gone boolean, requested boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select k.id, k.name, k.town, k.delivers_to, k.phone, k.website, k.delivery_note, k.note, k.plans, k.checked_on,
         s.saved_at, k.removed_at is not null,
         exists (select 1 from public.outside_kitchen_requests r where r.kitchen_id = k.id and r.customer_id = s.customer_id)
    from public.outside_kitchen_saves s
    join public.outside_kitchens k on k.id = s.kitchen_id
   where s.customer_id = auth.uid()
   order by s.saved_at desc;
$$;
revoke execute on function public.my_saved_kitchens() from public, anon, authenticated;
grant execute on function public.my_saved_kitchens() to authenticated;

create or replace function public.set_price_alerts(p_on boolean, p_consent_text text, p_consent_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if p_on then
    insert into public.price_alerts (customer_id, consent_text, consent_version)
    values (auth.uid(), p_consent_text, p_consent_version)
    on conflict (customer_id) do update
      set consent_text = excluded.consent_text, consent_version = excluded.consent_version,
          consented_at = now(), stopped_at = null;
  else
    update public.price_alerts set stopped_at = now() where customer_id = auth.uid() and stopped_at is null;
  end if;
end;
$$;
revoke execute on function public.set_price_alerts(boolean, text, text) from public, anon, authenticated;
grant execute on function public.set_price_alerts(boolean, text, text) to authenticated;

-- The email's stop link: anyone holding the token may stop the alerts (opening the page changes nothing).
create or replace function public.stop_price_alerts(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.price_alerts set stopped_at = coalesce(stopped_at, now()) where unsubscribe_token = p_token;
  return found;
end;
$$;
revoke execute on function public.stop_price_alerts(uuid) from public, anon, authenticated;
grant execute on function public.stop_price_alerts(uuid) to anon, authenticated;

-- For the daily sync: who to email about these kitchens' new prices. Server only.
create or replace function public.price_alert_recipients(p_kitchens text[])
returns table (customer_id uuid, email text, unsubscribe_token uuid, kitchen_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.customer_id, u.email::text, a.unsubscribe_token, s.kitchen_id
    from public.price_alerts a
    join auth.users u on u.id = a.customer_id
    join public.outside_kitchen_saves s on s.customer_id = a.customer_id
   where a.stopped_at is null and s.kitchen_id = any (p_kitchens) and u.email is not null;
$$;
revoke execute on function public.price_alert_recipients(text[]) from public, anon, authenticated;
grant execute on function public.price_alert_recipients(text[]) to service_role;

-- Admins: which kitchens customers ask for most (counts only, never who).
create or replace function public.outside_kitchen_demand()
returns table (
  id text, name text, town text, website text, phone text, requests integer, saves integer,
  last_requested_at timestamptz, removed boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins' using errcode = '42501';
  end if;
  return query
    select k.id, k.name, k.town, k.website, k.phone,
           (select count(*)::integer from public.outside_kitchen_requests r where r.kitchen_id = k.id),
           (select count(*)::integer from public.outside_kitchen_saves s where s.kitchen_id = k.id),
           (select max(r.requested_at) from public.outside_kitchen_requests r where r.kitchen_id = k.id),
           k.removed_at is not null
      from public.outside_kitchens k
     order by 6 desc, 7 desc, k.name;
end;
$$;
revoke execute on function public.outside_kitchen_demand() from public, anon, authenticated;
grant execute on function public.outside_kitchen_demand() to authenticated;
