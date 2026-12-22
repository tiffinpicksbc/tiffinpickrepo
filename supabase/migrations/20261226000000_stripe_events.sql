-- Phase 2, milestone 1c: Stripe webhook events, stored once each so a retried delivery never applies twice.
-- Written only by the server (service role) after the signature is verified. Admins can read them.

create table public.stripe_events (
  id text primary key check (id like 'evt_%'),
  type text not null,
  account text, -- connected account the event is about, if any
  livemode boolean not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

alter table public.stripe_events enable row level security;

create policy "Admins read Stripe events"
  on public.stripe_events for select to authenticated
  using ((select public.is_admin()));

grant select on public.stripe_events to authenticated;
grant select, insert, update on public.stripe_events to service_role;
