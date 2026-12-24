-- Kitchen contracts (founder, 2026-12-23: "generate a contract for each kitchen, which they will sign. It should be
-- editable in admin before I send it to them"). An admin starts a contract for one kitchen from the standard DRAFT
-- agreement and that kitchen's own terms, edits the text, and sends it. The kitchen's owner reads it in the portal and
-- signs by typing their name. Once sent the text can't change: a new version replaces it (the old one is withdrawn),
-- and a signed contract is kept as signed. The text is a DRAFT until a BC lawyer reviews it: pages say so on every
-- contract. Signing doesn't change who is listed (the agreement accepted at sign-up still does that).
create type public.contract_status as enum ('draft', 'sent', 'signed', 'withdrawn');

create table public.kitchen_contracts (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id),
  version smallint not null check (version >= 1),
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 50 and 40000),
  status public.contract_status not null default 'draft',
  created_by uuid references auth.users (id),
  sent_at timestamptz,
  sent_by uuid references auth.users (id),
  signed_at timestamptz,
  signed_by uuid references auth.users (id),
  signed_name text check (char_length(signed_name) between 2 and 100),
  withdrawn_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vendor_id, version),
  check (status not in ('sent', 'signed') or sent_at is not null),
  check (status <> 'signed' or (signed_at is not null and signed_by is not null and signed_name is not null))
);
-- At most one contract being written or waiting for a signature per kitchen.
create unique index kitchen_contracts_one_open on public.kitchen_contracts (vendor_id)
  where status in ('draft', 'sent');
create trigger kitchen_contracts_touch before update on public.kitchen_contracts
  for each row execute function public.touch_updated_at();

alter table public.kitchen_contracts enable row level security;
grant select on public.kitchen_contracts to authenticated;
grant select on public.kitchen_contracts to service_role;
-- Admins read every contract; a kitchen's owner reads its contracts once sent. Nobody writes directly.
create policy kitchen_contracts_read on public.kitchen_contracts
  for select to authenticated
  using (public.is_admin() or (status <> 'draft' and public.owns_vendor(vendor_id)));

-- Admin: start or change the kitchen's draft (p_id null starts a new version). Only drafts change.
create function public.save_kitchen_contract(p_vendor uuid, p_title text, p_body text, p_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only admins can write contracts' using errcode = '42501';
  end if;
  if p_id is null then
    if exists (select 1 from public.kitchen_contracts where vendor_id = p_vendor and status in ('draft', 'sent')) then
      raise exception 'This kitchen already has a contract in progress' using errcode = '23505';
    end if;
    insert into public.kitchen_contracts (vendor_id, version, title, body, created_by)
    values (
      p_vendor,
      coalesce((select max(version) from public.kitchen_contracts where vendor_id = p_vendor), 0) + 1,
      btrim(p_title), btrim(p_body), auth.uid()
    )
    returning id into v_id;
  else
    update public.kitchen_contracts
       set title = btrim(p_title), body = btrim(p_body)
     where id = p_id and vendor_id = p_vendor and status = 'draft'
    returning id into v_id;
    if v_id is null then
      raise exception 'Only a draft can be changed' using errcode = 'P0002';
    end if;
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (auth.uid(), 'save_kitchen_contract', 'kitchen_contracts', v_id::text, jsonb_build_object('vendor', p_vendor));
  return v_id;
end;
$$;
revoke execute on function public.save_kitchen_contract(uuid, text, text, uuid) from public, anon;
grant execute on function public.save_kitchen_contract(uuid, text, text, uuid) to authenticated;

-- Admin: send a draft to the kitchen. Returns the owner's id so the server can email them.
create function public.send_kitchen_contract(p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if not public.is_admin() then
    raise exception 'Only admins can send contracts' using errcode = '42501';
  end if;
  update public.kitchen_contracts c
     set status = 'sent', sent_at = now(), sent_by = auth.uid()
    from public.vendors v
   where c.id = p_id and c.status = 'draft' and v.id = c.vendor_id and v.deleted_at is null
  returning v.owner_id into v_owner;
  if not found then
    raise exception 'Only a draft can be sent' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id)
  values (auth.uid(), 'send_kitchen_contract', 'kitchen_contracts', p_id::text);
  return v_owner;
end;
$$;
revoke execute on function public.send_kitchen_contract(uuid) from public, anon;
grant execute on function public.send_kitchen_contract(uuid) to authenticated;

-- Admin: withdraw a draft or a contract waiting for a signature (to send a corrected version).
create function public.withdraw_kitchen_contract(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can withdraw contracts' using errcode = '42501';
  end if;
  update public.kitchen_contracts
     set status = 'withdrawn', withdrawn_at = now()
   where id = p_id and status in ('draft', 'sent');
  if not found then
    raise exception 'A signed contract stays signed' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id)
  values (auth.uid(), 'withdraw_kitchen_contract', 'kitchen_contracts', p_id::text);
end;
$$;
revoke execute on function public.withdraw_kitchen_contract(uuid) from public, anon;
grant execute on function public.withdraw_kitchen_contract(uuid) to authenticated;

-- The kitchen's owner signs a sent contract by typing their name.
create function public.sign_kitchen_contract(p_id uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_vendor uuid;
begin
  select vendor_id into v_vendor from public.kitchen_contracts where id = p_id and status = 'sent';
  if v_vendor is null or not public.owns_vendor(v_vendor) then
    raise exception 'There is no contract to sign' using errcode = 'P0002';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 100 then
    raise exception 'Type your full name to sign' using errcode = '22023';
  end if;
  update public.kitchen_contracts
     set status = 'signed', signed_at = now(), signed_by = auth.uid(), signed_name = btrim(p_name)
   where id = p_id;
  insert into public.audit_log (actor_id, action, target_table, target_id)
  values (auth.uid(), 'sign_kitchen_contract', 'kitchen_contracts', p_id::text);
end;
$$;
revoke execute on function public.sign_kitchen_contract(uuid, text) from public, anon;
grant execute on function public.sign_kitchen_contract(uuid, text) to authenticated;
