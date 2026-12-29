-- Removes the city "axu" (founder, 2026-12-29: "Remove the wrong city"). It is not a real place: an added row in
-- service_cities, shown after Harrison Hot Springs in every city list, on /tiffin, at /tiffin/axu and in the sitemap.
-- There is no "remove a city" in admin (rows can be pointed at), so this migration does it once, and only if nothing
-- uses it: every foreign key to service_cities is looked up from the catalogue (so no table is missed), plus the two
-- city columns without one (reviews.city, kitchen_prospects.serves). If anything uses it, the migration fails,
-- nothing changes, and the message says what uses it. The removed row is kept in audit_log, so it can be restored.
-- The notices say when and by what kind of account it was added; no ids or emails, because the Actions log is public.

do $$
declare
  v_row public.service_cities;
  v_added_by text;
  v_fk record;
  v_count bigint;
  v_used text[] := '{}';
  v_log record;
begin
  select * into v_row from public.service_cities where city = 'axu';
  if not found then
    raise notice 'axu: not on the city list, nothing to remove.';
    return;
  end if;
  if v_row.built_in then
    raise exception 'axu is a built-in city; not removing it.';
  end if;

  select case
           when v_row.added_by is null then 'no account recorded'
           when p.role = 'admin' then 'an admin account'
           when p.id is null then 'an account that no longer exists'
           else 'a non-admin account'
         end
    into v_added_by
  from (select 1) one
  left join public.profiles p on p.id = v_row.added_by;
  raise notice 'axu: label "%", region %, health authority %, ordering open %, added % by %.',
    v_row.label, v_row.region, v_row.health_authority, v_row.orders_open, v_row.added_at, v_added_by;
  for v_log in
    select a.action, a.created_at, (p.role = 'admin') as by_admin
    from public.audit_log a
    left join public.profiles p on p.id = a.actor_id
    where a.target_table = 'service_cities' and a.target_id = 'axu'
    order by a.created_at
  loop
    raise notice 'axu audit: % at % (by an admin: %).', v_log.action, v_log.created_at, coalesce(v_log.by_admin, false);
  end loop;

  for v_fk in
    select c.conrelid::regclass as tbl, a.attname as col
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.service_cities'::regclass
  loop
    execute format('select count(*) from %s where %I = $1', v_fk.tbl, v_fk.col) into v_count using 'axu';
    raise notice 'axu used by %.%: %', v_fk.tbl, v_fk.col, v_count;
    if v_count > 0 then
      v_used := v_used || format('%s.%s: %s', v_fk.tbl, v_fk.col, v_count);
    end if;
  end loop;

  select count(*) into v_count from public.reviews where city = 'axu';
  raise notice 'axu used by public.reviews.city: %', v_count;
  if v_count > 0 then
    v_used := v_used || format('public.reviews.city: %s', v_count);
  end if;
  select count(*) into v_count from public.kitchen_prospects where 'axu' = any (serves);
  raise notice 'axu used by public.kitchen_prospects.serves: %', v_count;
  if v_count > 0 then
    v_used := v_used || format('public.kitchen_prospects.serves: %s', v_count);
  end if;

  if cardinality(v_used) > 0 then
    raise exception 'axu is in use, not removing it: %', array_to_string(v_used, '; ');
  end if;

  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (null, 'remove_service_city', 'service_cities', 'axu',
          jsonb_build_object('reason', 'Not a real place (founder, 2026-12-29); nothing used it.',
                             'removed_row', to_jsonb(v_row)));
  delete from public.service_cities where city = 'axu';
  raise notice 'axu: removed; the row is kept in audit_log.';
end;
$$;
