-- GST charged by kitchens that are registered for it (founder, 2026-12-24: "each kitchen will decide if they want
-- to tax it or not ... they should have that input field in the kitchen portal").
-- A kitchen registered for GST/HST enters its GST number (9-digit business number + RT + 4 digits) on /kitchen and
-- switches "Charge GST" on. Its new orders then add GST at platform_settings.gst_rate_bps (5%) on the food and
-- delivery, before any Tiffin Picks credit (the kitchen is still paid the full price). The GST is part of what the
-- kitchen receives (total less our commission); commission stays on the food only. Each order keeps the rate and the
-- GST number it was charged under, for its receipt. The kitchen files and remits its own GST.
-- Open questions for the accountant are in CLAUDE.md (tax base with credits, platform rules for unregistered sellers).

alter table public.vendors
  add column gst_number text check (gst_number ~ '^[0-9]{9}RT[0-9]{4}$'),
  add column charges_gst boolean not null default false,
  add constraint vendors_gst_needs_number check (not charges_gst or gst_number is not null);
grant update (gst_number, charges_gst) on public.vendors to authenticated;

alter table public.platform_settings
  add column gst_rate_bps integer not null default 500 check (gst_rate_bps between 0 and 2000);

alter table public.orders drop constraint orders_tax_cents_check;
alter table public.orders
  add constraint orders_tax_cents_check check (tax_cents >= 0),
  add column tax_rate_bps integer check (tax_rate_bps between 0 and 2000),
  add column gst_number text,
  add constraint orders_tax_has_number check (tax_cents = 0 or (gst_number is not null and tax_rate_bps is not null));

-- Runs after orders_apply_credit (triggers fire in name order), so the total already has any credit taken off.
create function public.orders_apply_gst()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.vendors;
  r integer;
begin
  select * into v from public.vendors where id = new.vendor_id;
  if not v.charges_gst or v.gst_number is null then return new; end if;
  select s.gst_rate_bps into r from public.platform_settings s limit 1;
  new.tax_rate_bps := r;
  new.gst_number := v.gst_number;
  new.tax_cents := round((new.subtotal_cents + new.delivery_fee_cents)::numeric * r / 10000)::integer;
  new.total_cents := new.total_cents + new.tax_cents;
  return new;
end;
$$;
revoke execute on function public.orders_apply_gst() from public, anon, authenticated;
create trigger orders_apply_gst before insert on public.orders
  for each row execute function public.orders_apply_gst();

-- The price shown before ordering includes the kitchen's GST.
create or replace function public.checkout_preview(p_plan uuid, p_starts_on date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_plan public.plans;
  v_vendor public.vendors;
  v_days date[];
  v_tax integer := 0;
begin
  select * into v_plan from public.plans where id = p_plan and active and deleted_at is null;
  if not found then return null; end if;
  select * into v_vendor from public.vendors where id = v_plan.vendor_id;
  if not public.vendor_is_listed(v_vendor) then return null; end if;
  select array_agg(s.deliver_on order by s.deliver_on) into v_days
  from public.schedule_meals(v_vendor.id, v_plan.meals, p_starts_on) s;
  if v_vendor.charges_gst and v_vendor.gst_number is not null then
    select round((v_plan.price_cents + v_vendor.delivery_fee_cents * v_plan.meals)::numeric * s.gst_rate_bps / 10000)::integer
      into v_tax from public.platform_settings s limit 1;
  end if;
  return jsonb_build_object(
    'subtotal_cents', v_plan.price_cents,
    'delivery_fee_cents', v_vendor.delivery_fee_cents * v_plan.meals,
    'tax_cents', v_tax,
    'total_cents', v_plan.price_cents + v_vendor.delivery_fee_cents * v_plan.meals + v_tax,
    'min_order_cents', v_vendor.min_order_cents,
    'days', coalesce(to_jsonb(v_days), '[]'),
    'can_schedule', coalesce(array_length(v_days, 1), 0) = v_plan.meals
  );
end;
$$;

drop function public.checkout_details(uuid);
create function public.checkout_details(p_order uuid)
returns table (
  order_id uuid, code text, kitchen_name text, kitchen_slug text, stripe_account_id text, plan_name text,
  meals smallint, subtotal_cents integer, delivery_fee_cents integer, tax_cents integer, total_cents integer,
  commission_cents integer, created_at timestamptz, catering_request_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.code, v.business_name, v.slug, v.stripe_account_id, o.plan_name, o.meals, o.subtotal_cents,
         o.delivery_fee_cents, o.tax_cents, o.total_cents, o.commission_cents, o.created_at, q.request_id
  from public.orders o
  join public.vendors v on v.id = o.vendor_id
  left join public.catering_quotes q on q.id = o.catering_quote_id
  where o.id = p_order and o.customer_id = (select auth.uid()) and o.status = 'pending_payment';
$$;
revoke execute on function public.checkout_details(uuid) from public, anon;
grant execute on function public.checkout_details(uuid) to authenticated;

create or replace function public.my_order(p_order uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', o.id, 'code', o.code, 'status', o.status,
    'kitchen_name', v.business_name, 'kitchen_slug', v.slug, 'kitchen_phone', v.phone,
    'plan_name', o.plan_name, 'plan_kind', o.plan_kind, 'what_is_in_a_meal', o.what_is_in_a_meal,
    'meals', o.meals, 'starts_on', o.starts_on,
    'customer_name', o.customer_name, 'delivery_phone', o.delivery_phone, 'delivery_city', o.delivery_city,
    'delivery_address', o.delivery_address, 'delivery_notes', o.delivery_notes,
    'subtotal_cents', o.subtotal_cents, 'delivery_fee_cents', o.delivery_fee_cents, 'tax_cents', o.tax_cents, 'tax_rate_bps', o.tax_rate_bps, 'gst_number', o.gst_number,
    'total_cents', o.total_cents, 'refunded_cents', o.refunded_cents, 'paid_at', o.paid_at,
    'created_at', o.created_at,
    'is_gift', o.is_gift, 'gift_from', o.gift_from, 'gift_email', o.gift_email, 'gift_message', o.gift_message,
    'catering_request_id', (select q.request_id from public.catering_quotes q where q.id = o.catering_quote_id),
    'cancel_cutoff_hours', o.cancel_cutoff_hours,
    'kitchen_leaving_on', v.leaving_on, 'exit_refund_cents', o.exit_refund_cents,
    'refund_if_cancelled', case when o.status in ('awaiting_kitchen', 'active', 'paused') and public.order_cancellable(o)
                                then least(public.cancel_refund_cents(o), o.total_cents - o.refunded_cents) end,
    'cancel_refund_cents', o.cancel_refund_cents,
    'refund_pending', o.status = 'cancelled' and o.cancel_refund_cents > 0 and o.cancel_refund_id is null
                      and o.stripe_payment_intent_id is not null,
    'deliveries', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', d.id, 'deliver_on', d.deliver_on,
        'window_start', to_char(d.window_start, 'HH24:MI'), 'window_end', to_char(d.window_end, 'HH24:MI'),
        'status', d.status, 'failure_reason', d.failure_reason,
        'eta_from', d.eta_from, 'eta_to', d.eta_to, 'courier_name', d.courier_name,
        'delivered_at', d.delivered_at,
        'changeable', public.meal_changeable(d) and o.status in ('awaiting_kitchen', 'active')
                      and o.catering_quote_id is null)
        order by d.deliver_on), '[]')
      from public.deliveries d where d.order_id = o.id)
  )
  from public.orders o
  join public.vendors v on v.id = o.vendor_id
  where o.id = p_order and o.customer_id = (select auth.uid()) and o.status <> 'pending_payment';
$$;

create or replace function public.live_kitchen(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with v as (select * from public.vendors where slug = p_slug),
  today as (select (now() at time zone 'America/Vancouver')::date as d)
  select jsonb_build_object(
    'slug', v.slug,
    'business_name', v.business_name,
    'is_test', v.is_test,
    'base_city', v.base_city,
    'about', v.about,
    'permit_checked_on', (v.permit_checked_at at time zone 'America/Vancouver')::date,
    'delivery_fee_cents', v.delivery_fee_cents,
    'min_order_cents', v.min_order_cents,
    'charges_gst', v.charges_gst,
    'gst_rate_bps', case when v.charges_gst then (select s.gst_rate_bps from public.platform_settings s limit 1) end,
    'cities', (select coalesce(jsonb_agg(z.city order by z.city = v.base_city desc, z.city), '[]')
               from public.vendor_zones z where z.vendor_id = v.id),
    'days', (select coalesce(jsonb_agg(jsonb_build_object(
               'weekday', d.weekday,
               'start', to_char(d.window_start, 'HH24:MI'),
               'end', to_char(d.window_end, 'HH24:MI')) order by d.weekday), '[]')
             from public.vendor_delivery_days d where d.vendor_id = v.id),
    'closed', (select coalesce(jsonb_agg(jsonb_build_object('date', c.closed_on, 'reason', c.reason)
                 order by c.closed_on), '[]')
               from public.vendor_closed_dates c, today
               where c.vendor_id = v.id and c.closed_on between today.d and today.d + 60),
    'plans', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', p.id, 'kind', p.kind, 'name', p.name, 'what_is_in_a_meal', p.what_is_in_a_meal,
                'meals', p.meals, 'price_cents', p.price_cents, 'styles', p.styles,
                'protein_grams', p.protein_grams)
                order by array_position(array['trial', 'weekly', 'monthly'], p.kind::text), p.price_cents), '[]')
              from public.plans p where p.vendor_id = v.id and p.active and p.deleted_at is null),
    'dishes', (select coalesce(jsonb_agg(jsonb_build_object(
                 'id', m.id, 'name', m.name, 'description', m.description, 'diets', m.diets,
                 'contains', m.allergens_contains, 'may_contain', m.allergens_may_contain)
                 order by m.sort_order, m.created_at), '[]')
               from public.menu_items m where m.vendor_id = v.id and m.deleted_at is null),
    'menu', (select coalesce(jsonb_agg(jsonb_build_object('date', md.served_on, 'dishes', md.dishes)
               order by md.served_on), '[]')
             from (select served_on, jsonb_agg(menu_item_id) as dishes
                   from public.vendor_menu_days md
                   join public.menu_items m on m.id = md.menu_item_id and m.deleted_at is null, today
                   where md.vendor_id = v.id and md.served_on between today.d and today.d + 13
                     -- Only days the kitchen delivers and is open.
                     and exists (select 1 from public.vendor_delivery_days dd
                                 where dd.vendor_id = v.id and dd.weekday = extract(isodow from md.served_on))
                     and not exists (select 1 from public.vendor_closed_dates c
                                     where c.vendor_id = v.id and c.closed_on = md.served_on)
                   group by served_on) md)
  )
  from v
  where public.vendor_is_listed(v);
$$;
