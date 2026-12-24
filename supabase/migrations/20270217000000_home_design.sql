-- Which desktop home page the site shows (founder, 2026-12-24: "give me option in admin to change the view of landing
-- page"; "if I say revert to original then you change it back"). 'original' is the home page as it was on
-- 2026-12-24 (git tag home-original); 'editorial' is the desktop design after the 21st.dev meal-planning template.
-- Phones show the same page either way. Admins switch it on /admin/site; the home page reads it through home_design().

alter table public.platform_settings
  add column home_design text not null default 'editorial' check (home_design in ('original', 'editorial'));

-- Anyone may read which design is on (the home page is public); nothing else from the settings row.
create function public.home_design()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s.home_design from public.platform_settings s limit 1), 'original');
$$;
revoke execute on function public.home_design() from public;
grant execute on function public.home_design() to anon, authenticated, service_role;

create function public.set_home_design(p_design text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_before text;
begin
  if not public.is_admin() then
    raise exception 'Only admins can change the home page' using errcode = '42501';
  end if;
  if p_design not in ('original', 'editorial') then
    raise exception 'Unknown home page design' using errcode = 'P0001';
  end if;
  select home_design into v_before from public.platform_settings limit 1 for update;
  if v_before is distinct from p_design then
    update public.platform_settings set home_design = p_design where true;
    insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
    values (v_uid, 'set_home_design', 'platform_settings', null,
            jsonb_build_object('from', v_before, 'to', p_design));
  end if;
  return p_design;
end;
$$;
revoke execute on function public.set_home_design(text) from public, anon;
grant execute on function public.set_home_design(text) to authenticated;
