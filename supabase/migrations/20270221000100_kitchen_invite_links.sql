-- Commission model, step 2: who found each customer (founder, 2026-12-25). A kitchen shares its own invite link or QR
-- code (/k/<code>); a customer who orders from that kitchen within kitchen_link_days of opening it is the kitchen's
-- own customer. Everyone else was found by Tiffin Picks. It is decided once per customer and kitchen, by whichever
-- comes first, and never changes later, except that within own_claim_days of the first order the kitchen can say
-- "I already knew this customer" and the customer confirms it (or says no). Kitchens never upload customer lists.

alter table public.vendors
  add column invite_code text unique check (invite_code ~ '^[A-HJ-NP-Z2-9]{8}$');

create type public.customer_source as enum ('kitchen', 'platform');

create table public.customer_sources (
  customer_id uuid not null references auth.users (id) on delete cascade,
  vendor_id uuid not null references public.vendors (id),
  source public.customer_source not null,
  -- When it was decided: the first order with this kitchen. The intro months count from here.
  since timestamptz not null default now(),
  claim_requested_at timestamptz,
  claim_answered_at timestamptz,
  claim_accepted boolean,
  primary key (customer_id, vendor_id),
  check (claim_answered_at is null or claim_requested_at is not null),
  check ((claim_answered_at is null) = (claim_accepted is null))
);
create index customer_sources_vendor_idx on public.customer_sources (vendor_id);
alter table public.customer_sources enable row level security;
grant select on public.customer_sources to authenticated;
grant select on public.customer_sources to service_role;
-- The customer, the kitchen's owner and admins read it. Nobody writes it directly.
create policy customer_sources_read on public.customer_sources
  for select to authenticated
  using (customer_id = (select auth.uid()) or public.owns_vendor(vendor_id) or public.is_admin());

-- Orders placed before this step: their customers were found by us, from their first order.
insert into public.customer_sources (customer_id, vendor_id, source, since)
select customer_id, vendor_id, 'platform', min(created_at)
  from public.orders
 where customer_id is not null
 group by customer_id, vendor_id
on conflict do nothing;

-- Owner: the kitchen's invite code, made on first use.
create function public.my_kitchen_invite_code(p_vendor uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if not public.owns_vendor(p_vendor) then
    raise exception 'Not your kitchen' using errcode = '42501';
  end if;
  select invite_code into v_code from public.vendors where id = p_vendor;
  while v_code is null loop
    begin
      update public.vendors
         set invite_code = (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
                              from generate_series(1, 8))
       where id = p_vendor
      returning invite_code into v_code;
    exception when unique_violation then
      v_code := null;
    end;
  end loop;
  return v_code;
end;
$$;
revoke execute on function public.my_kitchen_invite_code(uuid) from public, anon;
grant execute on function public.my_kitchen_invite_code(uuid) to authenticated;

-- Anyone: where a kitchen's link goes (its page while listed) and how long it is remembered.
create function public.kitchen_invite(p_code text)
returns table (slug text, business_name text, listed boolean, link_days integer)
language sql
stable
security definer
set search_path = ''
as $$
  select v.slug, v.business_name, public.vendor_is_listed(v), s.kitchen_link_days::integer
    from public.vendors v cross join public.platform_settings s
   where v.invite_code = upper(p_code) and v.deleted_at is null;
$$;
revoke execute on function public.kitchen_invite(text) from public, anon, authenticated;
grant execute on function public.kitchen_invite(text) to anon, authenticated, service_role;

-- Signed in, at checkout: this customer came through the kitchen's link (the server checks the link is still
-- remembered). Counts only if nothing was decided for this customer and kitchen yet. Returns whether it counted.
create function public.note_kitchen_link(p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_vendor uuid;
  v_owner uuid;
  v_rows integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select id, owner_id into v_vendor, v_owner
    from public.vendors where invite_code = upper(p_code) and deleted_at is null;
  if v_vendor is null or v_owner = auth.uid() then
    return false;
  end if;
  insert into public.customer_sources (customer_id, vendor_id, source)
  values (auth.uid(), v_vendor, 'kitchen')
  on conflict do nothing;
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$$;
revoke execute on function public.note_kitchen_link(text) from public, anon;
grant execute on function public.note_kitchen_link(text) to authenticated;

-- Every new order: a customer with no source yet for this kitchen was found by us (first come counts).
create function public.orders_record_source()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.customer_id is not null then
    insert into public.customer_sources (customer_id, vendor_id, source)
    values (new.customer_id, new.vendor_id, 'platform')
    on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke execute on function public.orders_record_source() from public, anon, authenticated;
create trigger orders_record_source after insert on public.orders
  for each row execute function public.orders_record_source();

-- Owner: "I already knew this customer", for the customer of one of the kitchen's orders, within own_claim_days of
-- their first order, once. Returns the customer, to email.
create function public.claim_own_customer(p_order uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer uuid;
  v_vendor uuid;
  v_rows integer;
begin
  select customer_id, vendor_id into v_customer, v_vendor from public.orders where id = p_order;
  if v_vendor is null or not public.owns_vendor(v_vendor) then
    raise exception 'Not your order' using errcode = '42501';
  end if;
  update public.customer_sources c
     set claim_requested_at = now()
    from public.platform_settings s
   where c.customer_id = v_customer and c.vendor_id = v_vendor and c.source = 'platform'
     and c.claim_requested_at is null and c.since > now() - make_interval(days => s.own_claim_days);
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'This customer can''t be claimed' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (auth.uid(), 'claim_own_customer', 'orders', p_order::text, jsonb_build_object('vendor_id', v_vendor));
  return v_customer;
end;
$$;
revoke execute on function public.claim_own_customer(uuid) from public, anon;
grant execute on function public.claim_own_customer(uuid) to authenticated;

-- Customer: answers a kitchen's "I already knew this customer". Yes makes them the kitchen's own customer from now on.
create function public.answer_kitchen_claim(p_vendor uuid, p_yes boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  update public.customer_sources
     set claim_answered_at = now(), claim_accepted = p_yes,
         source = case when p_yes then 'kitchen'::public.customer_source else source end
   where customer_id = auth.uid() and vendor_id = p_vendor
     and claim_requested_at is not null and claim_answered_at is null;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'Nothing to answer' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (auth.uid(), 'answer_kitchen_claim', 'vendors', p_vendor::text, jsonb_build_object('accepted', p_yes));
end;
$$;
revoke execute on function public.answer_kitchen_claim(uuid, boolean) from public, anon;
grant execute on function public.answer_kitchen_claim(uuid, boolean) to authenticated;

-- Customer: kitchens waiting for an answer, with their names.
create function public.my_kitchen_claims()
returns table (vendor_id uuid, business_name text, requested_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.vendor_id, v.business_name, c.claim_requested_at
    from public.customer_sources c join public.vendors v on v.id = c.vendor_id
   where c.customer_id = auth.uid() and c.claim_requested_at is not null and c.claim_answered_at is null
   order by c.claim_requested_at;
$$;
revoke execute on function public.my_kitchen_claims() from public, anon;
grant execute on function public.my_kitchen_claims() to authenticated;
