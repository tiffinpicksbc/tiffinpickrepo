-- Prospects, part 2 (founder, 2026-12-23): "Find more" searches the web from the admin page and adds what it finds;
-- admins email a prospect from hello@tiffinpicks.ca with an editable template; every email carries an opt-out link.

-- Where a row came from: our own research, the "Find more" search, or an admin.
alter table public.kitchen_prospects
  add column found_by text not null default 'research' check (found_by in ('research', 'search', 'admin')),
  add column website_host text generated always as
    (lower(substring(website from '^https?://(?:www\.)?([^/:?#]+)'))) stored,
  add column unsubscribe_token uuid not null default gen_random_uuid(),
  add column last_emailed_at timestamptz;

create unique index kitchen_prospects_website_host_key on public.kitchen_prospects (website_host);
create unique index kitchen_prospects_unsubscribe_token_key on public.kitchen_prospects (unsubscribe_token);

-- "Not a tiffin service": kept so a later search doesn't add it again; never counted or emailed.
alter table public.kitchen_prospects drop constraint kitchen_prospects_status_check;
alter table public.kitchen_prospects add constraint kitchen_prospects_status_check
  check (status in ('not_contacted', 'contacted', 'interested', 'joined', 'declined', 'do_not_contact', 'not_a_fit'));

create or replace function public.prospect_city_counts()
returns table (city text, services integer)
language sql
stable
security definer
set search_path = ''
as $$
  select c, count(*)::integer
    from public.kitchen_prospects p, unnest(p.serves) c
   where p.status not in ('declined', 'do_not_contact', 'joined', 'not_a_fit')
   group by c;
$$;

-- Each "Find more" search, so the next one picks the cities searched longest ago.
create table public.prospect_searches (
  id bigint generated always as identity primary key,
  city text not null references public.service_cities (city),
  results integer not null check (results >= 0),
  added integer not null check (added >= 0),
  searched_by uuid references auth.users (id) on delete set null,
  searched_at timestamptz not null default now()
);
create index prospect_searches_city_idx on public.prospect_searches (city, searched_at desc);
alter table public.prospect_searches enable row level security;
grant select on public.prospect_searches to authenticated;
create policy "admins read prospect searches" on public.prospect_searches
  for select to authenticated using ((select public.is_admin()));

-- Adds what a search found for one city: rows of {name, kind, website, serves, phone, email, cuisine, source_url}.
-- Skips any whose website or name is already listed. Returns how many were added.
create or replace function public.add_found_prospects(p_city text, p_results integer, p_found jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_added integer;
begin
  if not public.is_admin() then
    raise exception 'Only admins can add prospects' using errcode = '42501';
  end if;
  if not public.is_service_city(p_city) then
    raise exception 'Unknown city' using errcode = '22023';
  end if;
  with ins as (
    insert into public.kitchen_prospects
      (name, kind, base_city, serves, website, phone, email, cuisine, source_url, checked_on, found_by)
    select left(btrim(f ->> 'name'), 120),
           case when f ->> 'kind' = 'restaurant' then 'restaurant' else 'tiffin_service' end,
           p_city,
           array(select c from (select jsonb_array_elements_text(coalesce(f -> 'serves', '[]')) c
                                 union select p_city) s
                  where public.is_service_city(c) order by c),
           f ->> 'website', f ->> 'phone', f ->> 'email', left(f ->> 'cuisine', 200),
           coalesce(f ->> 'source_url', f ->> 'website'),
           (now() at time zone 'America/Vancouver')::date, 'search'
      from jsonb_array_elements(p_found) f
     where char_length(btrim(coalesce(f ->> 'name', ''))) >= 2 and f ->> 'website' ~ '^https?://'
    on conflict do nothing
    returning 1
  )
  select count(*) into v_added from ins;
  insert into public.prospect_searches (city, results, added, searched_by) values (p_city, p_results, v_added, v_uid);
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (v_uid, 'find_prospects', 'kitchen_prospects', p_city,
          jsonb_build_object('results', p_results, 'added', v_added));
  return v_added;
end;
$$;
revoke execute on function public.add_found_prospects(text, integer, jsonb) from public, anon;
grant execute on function public.add_found_prospects(text, integer, jsonb) to authenticated;

-- The business mailing address every outreach email must carry (Canada's anti-spam law). Set on /admin/prospects.
alter table public.platform_settings
  add column business_mailing_address text check (char_length(business_mailing_address) between 10 and 300);

create or replace function public.set_business_mailing_address(p_address text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can change settings' using errcode = '42501';
  end if;
  update public.platform_settings set business_mailing_address = nullif(btrim(p_address), '') where id;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (auth.uid(), 'set_business_mailing_address', 'platform_settings', 'true', '{}');
end;
$$;
revoke execute on function public.set_business_mailing_address(text) from public, anon;
grant execute on function public.set_business_mailing_address(text) to authenticated;

-- Emails sent to prospects, exactly as sent.
create table public.prospect_emails (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid not null references public.kitchen_prospects (id) on delete cascade,
  to_email text not null,
  subject text not null,
  body text not null,
  resend_id text,
  sent_by uuid references auth.users (id) on delete set null,
  sent_at timestamptz not null default now()
);
create index prospect_emails_prospect_id_idx on public.prospect_emails (prospect_id, sent_at desc);
alter table public.prospect_emails enable row level security;
grant select on public.prospect_emails to authenticated;
create policy "admins read prospect emails" on public.prospect_emails
  for select to authenticated using ((select public.is_admin()));

-- Whether a prospect may be emailed now: not opted out, declined or not a fit. The server checks it before sending.
create or replace function public.prospect_emailable(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() and exists (
    select 1 from public.kitchen_prospects
     where id = p_id and status not in ('do_not_contact', 'declined', 'not_a_fit'));
$$;
revoke execute on function public.prospect_emailable(uuid) from public, anon;
grant execute on function public.prospect_emailable(uuid) to authenticated;

-- Records a sent email (after Resend accepted it), moves "not contacted" to "contacted", audited.
create or replace function public.record_prospect_email(p_id uuid, p_to text, p_subject text, p_body text, p_resend_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if not public.is_admin() then
    raise exception 'Only admins can email prospects' using errcode = '42501';
  end if;
  insert into public.prospect_emails (prospect_id, to_email, subject, body, resend_id, sent_by)
  values (p_id, p_to, p_subject, p_body, p_resend_id, v_uid);
  update public.kitchen_prospects
     set last_emailed_at = now(),
         status = case when status = 'not_contacted' then 'contacted' else status end
   where id = p_id;
  insert into public.audit_log (actor_id, action, target_table, target_id, metadata)
  values (v_uid, 'email_prospect', 'kitchen_prospects', p_id::text, jsonb_build_object('resend_id', p_resend_id));
end;
$$;
revoke execute on function public.record_prospect_email(uuid, text, text, text, text) from public, anon;
grant execute on function public.record_prospect_email(uuid, text, text, text, text) to authenticated;

-- The opt-out link in every email (/stop-emails?t=<token>): anyone with the link. Returns the business name, or null.
create or replace function public.prospect_unsubscribe(p_token uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_name text;
begin
  update public.kitchen_prospects set status = 'do_not_contact'
   where unsubscribe_token = p_token
   returning id, name into v_id, v_name;
  if v_id is not null then
    insert into public.audit_log (action, target_table, target_id, metadata)
    values ('prospect_unsubscribed', 'kitchen_prospects', v_id::text, '{}');
  end if;
  return v_name;
end;
$$;
revoke execute on function public.prospect_unsubscribe(uuid) from public;
grant execute on function public.prospect_unsubscribe(uuid) to anon, authenticated;
