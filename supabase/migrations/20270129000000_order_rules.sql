-- Order rules admins change at /admin/terms (founder, 2026-12-22: "make it parameterized so I simply update in
-- admin"). The values already live in platform_settings; this lets customer and kitchen pages show the rules in
-- force instead of hard-coded numbers.

create function public.order_rules()
returns table (
  change_cutoff_hours smallint,
  catering_min_days_ahead smallint,
  default_catering_cancel_hours smallint,
  leaving_notice_days smallint
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.change_cutoff_hours, s.catering_min_days_ahead, s.default_catering_cancel_hours, s.leaving_notice_days
  from public.platform_settings s
  where s.id;
$$;
revoke execute on function public.order_rules() from public;
grant execute on function public.order_rules() to anon, authenticated, service_role;

-- Admins change them at /admin/terms (the update policy on platform_settings already limits rows to admins).
grant update (change_cutoff_hours, catering_min_days_ahead, default_catering_cancel_hours, leaving_notice_days)
  on public.platform_settings to authenticated;
