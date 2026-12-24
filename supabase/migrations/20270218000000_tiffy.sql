-- Tiffy, our AI helper (founder, 2026-12-24: "yes build what all you suggested", "Tiffy is good"). It runs on
-- Cloudflare Workers AI, whose first 10,000 neurons a day (UTC) are free; past that the free Workers plan fails
-- and the paid plan bills. The founder can't spend money, so every call is counted here first and refused once
-- the day's count would pass `tiffy_daily_neurons` (default 6,000, never above 9,500), so Tiffy never costs
-- anything whichever plan the account is on. Admins switch Tiffy off or change the limit on /admin/tiffy.

alter table public.platform_settings
  add column tiffy_on boolean not null default true,
  add column tiffy_daily_neurons integer not null default 6000
    check (tiffy_daily_neurons between 0 and 9500);

-- One row per UTC day and feature: how many calls and how many neurons (estimated when started, corrected with
-- what Cloudflare reports when finished). Counts only, never what was asked or answered.
create table public.tiffy_usage (
  day date not null,
  feature text not null check (feature ~ '^[a-z_]{1,40}$'),
  calls integer not null default 0 check (calls >= 0),
  neurons numeric(12, 2) not null default 0 check (neurons >= 0),
  primary key (day, feature)
);
alter table public.tiffy_usage enable row level security;
grant select on public.tiffy_usage to authenticated;
grant select on public.tiffy_usage to service_role;
create policy "admins read tiffy usage" on public.tiffy_usage
  for select to authenticated using ((select public.is_admin()));

-- Called by the server before each model call. Takes the day's lock (the settings row), checks Tiffy is on and
-- that the estimate fits under the day's limit, and books it. Returns false to refuse.
create function public.tiffy_start(p_feature text, p_estimate numeric)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_on boolean;
  v_limit integer;
  v_day date := (now() at time zone 'utc')::date;
  v_used numeric;
begin
  if p_estimate is null or p_estimate <= 0 or p_estimate > 2000 then
    raise exception 'Estimate out of range' using errcode = 'P0001';
  end if;
  select tiffy_on, tiffy_daily_neurons into v_on, v_limit from public.platform_settings limit 1 for update;
  if not coalesce(v_on, false) then
    return false;
  end if;
  select coalesce(sum(neurons), 0) into v_used from public.tiffy_usage where day = v_day;
  if v_used + p_estimate > v_limit then
    return false;
  end if;
  insert into public.tiffy_usage (day, feature, calls, neurons)
  values (v_day, p_feature, 1, p_estimate)
  on conflict (day, feature) do update
    set calls = public.tiffy_usage.calls + 1, neurons = public.tiffy_usage.neurons + excluded.neurons;
  return true;
end;
$$;
revoke execute on function public.tiffy_start(text, numeric) from public, anon, authenticated;
grant execute on function public.tiffy_start(text, numeric) to service_role;

-- Called after the model answers (or fails) with what it really used, so the count stays true. A failed call
-- passes 0 and gives the estimate back.
create function public.tiffy_finish(p_feature text, p_estimate numeric, p_actual numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'utc')::date;
begin
  if p_actual is null or p_actual < 0 or p_actual > 20000 then
    raise exception 'Usage out of range' using errcode = 'P0001';
  end if;
  update public.tiffy_usage
     set neurons = greatest(0, neurons - coalesce(p_estimate, 0) + p_actual)
   where day = v_day and feature = p_feature;
end;
$$;
revoke execute on function public.tiffy_finish(text, numeric, numeric) from public, anon, authenticated;
grant execute on function public.tiffy_finish(text, numeric, numeric) to service_role;

create function public.set_tiffy_settings(p_on boolean, p_daily_neurons integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_on boolean;
  v_limit integer;
begin
  if not public.is_admin() then
    raise exception 'Only admins can change Tiffy' using errcode = '42501';
  end if;
  if p_on is null or p_daily_neurons is null or p_daily_neurons not between 0 and 9500 then
    raise exception 'The daily limit must be between 0 and 9,500' using errcode = 'P0001';
  end if;
  select tiffy_on, tiffy_daily_neurons into v_on, v_limit from public.platform_settings limit 1 for update;
  update public.platform_settings set tiffy_on = p_on, tiffy_daily_neurons = p_daily_neurons where true;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (v_uid, 'set_tiffy_settings', 'platform_settings', null,
          jsonb_build_object('from', jsonb_build_object('on', v_on, 'daily_neurons', v_limit),
                             'to', jsonb_build_object('on', p_on, 'daily_neurons', p_daily_neurons)));
end;
$$;
revoke execute on function public.set_tiffy_settings(boolean, integer) from public, anon;
grant execute on function public.set_tiffy_settings(boolean, integer) to authenticated;

-- Translations of kitchen-portal pages (founder, 2026-12-24: Punjabi, Hindi and Gujarati help for kitchens). The
-- same page text in the same language is translated once and reused, so it costs nothing the second time. Keyed by
-- a hash of the language and the text; only the server reads or writes it. Pages with customers' details are never
-- translated (src/lib/tiffy/translate.ts).
create table public.tiffy_translations (
  key text primary key check (key ~ '^[a-f0-9]{64}$'),
  lang text not null check (lang in ('pa', 'hi', 'gu')),
  translation text not null check (char_length(translation) <= 20000),
  created_at timestamptz not null default now()
);
alter table public.tiffy_translations enable row level security;
grant select, insert, update on public.tiffy_translations to service_role;
-- No policies: signed-in users and visitors can't read or write it; the server uses the service role.
