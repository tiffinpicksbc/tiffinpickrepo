-- "Add from a link" (founder, 2026-12-23: no paid search): an admin searches in their own browser, pastes a business
-- link, and the server fills in what the page says. Adds one prospect, found_by = 'admin', audited. Returns its id,
-- or null when that website or name is already listed.
create or replace function public.add_prospect(
  p_name text, p_kind text, p_city text, p_serves text[], p_source_url text,
  p_website text default null, p_instagram text default null, p_phone text default null, p_email text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only admins can add prospects' using errcode = '42501';
  end if;
  if not public.is_service_city(p_city) then
    raise exception 'Unknown city' using errcode = '22023';
  end if;
  insert into public.kitchen_prospects
    (name, kind, base_city, serves, website, instagram, phone, email, source_url, checked_on, found_by)
  values (left(btrim(p_name), 120), p_kind, p_city,
          array(select c from (select unnest(coalesce(p_serves, '{}')) c union select p_city) s
                 where public.is_service_city(c) order by c),
          p_website, p_instagram, p_phone, p_email, p_source_url,
          (now() at time zone 'America/Vancouver')::date, 'admin')
  on conflict do nothing
  returning id into v_id;
  if v_id is not null then
    insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
    values (auth.uid(), 'add_prospect', 'kitchen_prospects', v_id::text, jsonb_build_object('source', p_source_url));
  end if;
  return v_id;
end;
$$;
revoke execute on function public.add_prospect(text, text, text, text[], text, text, text, text, text)
  from public, anon;
grant execute on function public.add_prospect(text, text, text, text[], text, text, text, text, text)
  to authenticated;
