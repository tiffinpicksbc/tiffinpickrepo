-- Reliability: scheduled jobs.
--
-- A GitHub Actions schedule calls POST /api/jobs/<name> on the live site with a shared secret. The Worker runs
-- the job with the service role and records it in job_runs, one row per job per Vancouver day, so a retried or
-- repeated call does nothing twice. Admins read the runs; only the service role writes them.

create type public.job_run_status as enum ('running', 'succeeded', 'failed');

create table public.job_runs (
  id bigint generated always as identity primary key,
  job text not null check (job ~ '^[a-z][a-z0-9-]{1,39}$'),
  run_on date not null, -- the day in Vancouver
  status public.job_run_status not null default 'running',
  attempts integer not null default 1 check (attempts >= 1),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  -- Counts only: never personal data.
  result jsonb not null default '{}',
  error text check (char_length(error) <= 500),
  unique (job, run_on)
);

comment on table public.job_runs is
  'One row per scheduled job per Vancouver day. Written by the service role only (src/server/jobs).';

alter table public.job_runs enable row level security;

create policy "Admins read job runs"
  on public.job_runs for select to authenticated
  using ((select public.is_admin()));

revoke all on public.job_runs from anon, authenticated;
grant select on public.job_runs to authenticated;
grant select, insert, update on public.job_runs to service_role;

-- Today's date in Vancouver, the day jobs are counted by.
create function public.vancouver_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Vancouver')::date;
$$;

grant execute on function public.vancouver_today() to anon, authenticated, service_role;

-- Starts today's run of a job. Returns the run id, or null when the job already succeeded today or another call
-- is running it now. A failed run, or one stuck "running" for over 15 minutes, may be started again.
create function public.start_job_run(p_job text)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_today date := public.vancouver_today();
  v_id bigint;
  v_run public.job_runs;
begin
  insert into public.job_runs (job, run_on) values (p_job, v_today)
  on conflict (job, run_on) do nothing
  returning id into v_id;
  if v_id is not null then
    return v_id;
  end if;

  select * into v_run from public.job_runs where job = p_job and run_on = v_today for update;
  if v_run.status = 'succeeded'
     or (v_run.status = 'running' and v_run.started_at > now() - interval '15 minutes') then
    return null;
  end if;

  update public.job_runs
     set status = 'running', attempts = attempts + 1, started_at = now(), finished_at = null, error = null
   where id = v_run.id;
  return v_run.id;
end;
$$;

create function public.finish_job_run(p_id bigint, p_ok boolean, p_result jsonb, p_error text)
returns void
language sql
set search_path = ''
as $$
  update public.job_runs
     set status = case when p_ok then 'succeeded'::public.job_run_status else 'failed'::public.job_run_status end,
         finished_at = now(),
         result = coalesce(p_result, '{}'),
         error = nullif(left(p_error, 500), '')
   where id = p_id;
$$;

revoke execute on function public.start_job_run(text) from public, anon, authenticated;
revoke execute on function public.finish_job_run(bigint, boolean, jsonb, text) from public, anon, authenticated;
grant execute on function public.start_job_run(text) to service_role;
grant execute on function public.finish_job_run(bigint, boolean, jsonb, text) to service_role;

-- Permit reminders ----------------------------------------------------------------------------------------------
--
-- Approved kitchens get a reminder 30, 14 and 3 days before their checked permit expires. Each reminder is
-- recorded once per kitchen, permit expiry and step. If a day's job is missed, the next run sends the step the
-- kitchen is now in (never the older ones). Expired kitchens are already hidden by vendor_is_live().

create table public.permit_reminders (
  id bigint generated always as identity primary key,
  vendor_id uuid not null references public.vendors (id) on delete cascade,
  permit_expires_on date not null,
  days_before smallint not null check (days_before in (30, 14, 3)),
  created_at timestamptz not null default now(),
  emailed_at timestamptz, -- null until the email has been handed to the email provider
  unique (vendor_id, permit_expires_on, days_before)
);

alter table public.permit_reminders enable row level security;

create policy "Admins read permit reminders"
  on public.permit_reminders for select to authenticated
  using ((select public.is_admin()));

revoke all on public.permit_reminders from anon, authenticated;
grant select on public.permit_reminders to authenticated;
grant select, insert on public.permit_reminders to service_role;
grant update (emailed_at) on public.permit_reminders to service_role;

-- Records the reminders due today and returns those not emailed yet, with the owner's email address so the
-- server can send them. Service role only (it reads auth.users).
create function public.queue_permit_reminders()
returns table (
  reminder_id bigint,
  vendor_id uuid,
  business_name text,
  owner_email text,
  permit_expires_on date,
  days_before smallint
)
language sql
security definer
set search_path = ''
as $$
  with today as (select public.vancouver_today() as d),
  due as (
    select v.id as vendor_id, v.permit_expires_on,
           (case when v.permit_expires_on - t.d <= 3 then 3
                 when v.permit_expires_on - t.d <= 14 then 14
                 else 30 end)::smallint as days_before
      from public.vendors v, today t
     where v.status = 'approved'
       and v.deleted_at is null
       and v.permit_expires_on between t.d and t.d + 30
  ),
  added as (
    insert into public.permit_reminders (vendor_id, permit_expires_on, days_before)
    select vendor_id, permit_expires_on, days_before from due
    on conflict do nothing
    returning id, vendor_id, permit_expires_on, days_before
  ),
  pending as (
    select id, vendor_id, permit_expires_on, days_before from added
    union
    select r.id, r.vendor_id, r.permit_expires_on, r.days_before
      from public.permit_reminders r
      join due d using (vendor_id, permit_expires_on, days_before)
     where r.emailed_at is null
  )
  select p.id, p.vendor_id, v.business_name, u.email::text, p.permit_expires_on, p.days_before
    from pending p
    join public.vendors v on v.id = p.vendor_id
    join auth.users u on u.id = v.owner_id
   order by p.id;
$$;

revoke execute on function public.queue_permit_reminders() from public, anon, authenticated;
grant execute on function public.queue_permit_reminders() to service_role;

-- Health ---------------------------------------------------------------------------------------------------------

-- Counts only, for the health job: listed kitchens and orders still being served.
create function public.job_health_counts()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'listed_kitchens', (select count(*) from public.vendors v where public.vendor_is_listed(v)),
    'open_orders', (select count(*) from public.orders
                     where status in ('awaiting_kitchen', 'active', 'paused'))
  );
$$;

revoke execute on function public.job_health_counts() from public, anon, authenticated;
grant execute on function public.job_health_counts() to service_role;
