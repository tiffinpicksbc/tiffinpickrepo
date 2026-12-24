-- Plan templates (founder, 2026-12-23): ready-made plans kitchens start from, so they have less to set up. Admins
-- create, change and hide them at /admin/plan-templates; kitchens see the active ones on /kitchen/plans, where one
-- fills in the "Add a plan" form and the kitchen adds its price. A template is only a starting point: the plan the
-- kitchen saves is its own row in public.plans, and changing a template never changes a kitchen's plans.
create table public.plan_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 60),
  kind public.plan_kind not null,
  meals smallint not null check (meals between 1 and 62),
  what_is_in_a_meal text not null check (char_length(what_is_in_a_meal) between 1 and 300),
  note text check (char_length(note) <= 80),
  sort_order smallint not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger plan_templates_touch before update on public.plan_templates
  for each row execute function public.touch_updated_at();

alter table public.plan_templates enable row level security;
grant select on public.plan_templates to authenticated;
grant select on public.plan_templates to service_role;
-- Signed-in kitchens read active templates; admins read all. Nobody writes directly: the functions below.
create policy plan_templates_read on public.plan_templates
  for select to authenticated using (active or public.is_admin());

create function public.save_plan_template(
  p_name text,
  p_kind public.plan_kind,
  p_meals integer,
  p_what_is_in_a_meal text,
  p_note text default null,
  p_sort_order integer default 0,
  p_id uuid default null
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
    raise exception 'Only admins can change plan templates' using errcode = '42501';
  end if;
  if p_id is null then
    insert into public.plan_templates (name, kind, meals, what_is_in_a_meal, note, sort_order)
    values (btrim(p_name), p_kind, p_meals, btrim(p_what_is_in_a_meal), nullif(btrim(coalesce(p_note, '')), ''),
            coalesce(p_sort_order, 0))
    returning id into v_id;
  else
    update public.plan_templates
       set name = btrim(p_name), kind = p_kind, meals = p_meals, what_is_in_a_meal = btrim(p_what_is_in_a_meal),
           note = nullif(btrim(coalesce(p_note, '')), ''), sort_order = coalesce(p_sort_order, 0)
     where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Template not found' using errcode = 'P0002';
    end if;
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (auth.uid(), 'save_plan_template', 'plan_templates', v_id::text, jsonb_build_object('name', btrim(p_name)));
  return v_id;
end;
$$;
revoke execute on function public.save_plan_template(text, public.plan_kind, integer, text, text, integer, uuid)
  from public, anon;
grant execute on function public.save_plan_template(text, public.plan_kind, integer, text, text, integer, uuid)
  to authenticated;

create function public.set_plan_template_active(p_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can change plan templates' using errcode = '42501';
  end if;
  update public.plan_templates set active = p_active where id = p_id;
  if not found then
    raise exception 'Template not found' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (auth.uid(), 'set_plan_template_active', 'plan_templates', p_id::text, jsonb_build_object('active', p_active));
end;
$$;
revoke execute on function public.set_plan_template_active(uuid, boolean) from public, anon;
grant execute on function public.set_plan_template_active(uuid, boolean) to authenticated;

-- The starting set (founder can change or hide any of them).
insert into public.plan_templates (name, kind, meals, what_is_in_a_meal, note, sort_order) values
  ('Single tiffin', 'trial', 1, 'Dal, sabzi, 4 rotis, rice and salad', 'One meal to try you', 10),
  ('1-week trial', 'trial', 5, 'Dal, sabzi, 4 rotis, rice and salad', '5 meals, Monday to Friday', 20),
  ('Weekly, Mon–Fri', 'weekly', 5, 'Dal, sabzi, 4 rotis, rice and salad', '5 meals a week', 30),
  ('Weekly, Mon–Sat', 'weekly', 6, 'Dal, sabzi, 4 rotis, rice and salad', '6 meals a week', 40),
  ('2 weeks, Mon–Fri', 'weekly', 10, 'Dal, sabzi, 4 rotis, rice and salad', '10 meals', 50),
  ('4 weeks, Mon–Fri', 'monthly', 20, 'Dal, sabzi, 4 rotis, rice and salad', '20 meals', 60),
  ('4 weeks, Mon–Sat', 'monthly', 24, 'Dal, sabzi, 4 rotis, rice and salad', '24 meals', 70),
  ('4 weeks non-veg, Mon–Fri', 'monthly', 20, 'Chicken curry, dal, 4 rotis, rice and salad', '20 meals', 80);
