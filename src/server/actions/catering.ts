"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { BUILT_IN_CITIES, shortCityLabel } from "@/lib/constants/cities";
import { logError } from "@/lib/log";
import { site } from "@/lib/site";
import { checkoutSessionParams, type CheckoutOrder } from "@/lib/stripe/checkout";
import {
  acceptQuoteSchema,
  CANCEL_WINDOWS,
  cateringQuoteSchema,
  cateringRequestSchema,
  eventDateLabel,
  timeLabel,
} from "@/lib/validation/catering";
import { formatCents } from "@/lib/validation/menu";
import { formDataToObject } from "@/lib/validation/waitlist";
import type { FormState } from "@/server/actions/form-state";
import { sendEmail } from "@/server/email";
import { kitchenOrNull } from "@/server/kitchen/auth";
import { allowRequest } from "@/server/rate-limit";
import { stripe, stripeReady } from "@/server/stripe/client";
import { createServiceClient } from "@/server/supabase/service";
import { createSessionClient } from "@/server/supabase/session";

// Catering (milestone 7). The database decides who may do what (see 20270121000000_catering.sql); these
// actions validate forms, send the emails and open Stripe Checkout.

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const errors: Record<string, string> = {};
  for (const i of issues) errors[String(i.path[0])] ??= i.message;
  return errors;
}

/** P0001 messages are written for people; anything else is ours. */
function dbMessage(error: { code?: string; message?: string } | null, fallback: string, event: string) {
  if (error?.code === "P0001" && error.message) return error.message;
  logError(event, { code: error?.code, message: error?.message });
  return fallback;
}

const cityLabel = (value: string) =>
  BUILT_IN_CITIES.find((c) => c.value === value)?.label ?? shortCityLabel(value);

async function ownerEmail(ownerId: string) {
  const { data } = await createServiceClient().auth.admin.getUserById(ownerId);
  return data?.user?.email ?? null;
}

/** Customer: send an event request; matching kitchens are emailed. */
export async function createCateringRequest(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form, ["diets"]);
  const parsed = cateringRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", errors: fieldErrors(parsed.error.issues), values: raw as FormState["values"] };
  }
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: "error", message: "Please sign in again.", values: raw as FormState["values"] };
  if (!(await allowRequest("catering-request", 5, 3600))) {
    return {
      status: "error",
      message: "Too many requests. Please try again later.",
      values: raw as FormState["values"],
    };
  }
  const f = parsed.data;
  const { data: id, error } = await supabase.rpc("create_catering_request", {
    p_city: f.city,
    p_event_on: f.eventOn,
    p_deliver_at: f.deliverAt,
    p_guests: f.guests,
    p_diets: f.diets,
    p_details: f.details ?? "",
    ...(f.budget !== null && { p_budget_cents: f.budget }),
  });
  if (error || !id) {
    return {
      status: "error",
      message: dbMessage(
        error,
        "We could not send your request. Please try again.",
        "catering.request_failed",
      ),
      values: raw as FormState["values"],
    };
  }
  await emailKitchensNewRequest(id);
  redirect(`/account/catering/${id}?sent=1`);
}

/** Tells every matching kitchen about a new request, once each. No customer details. */
async function emailKitchensNewRequest(requestId: string) {
  const db = createServiceClient();
  const { data: request } = await db
    .from("catering_requests")
    .select("code, city, event_on, deliver_at, guests, diets, budget_cents, details")
    .eq("id", requestId)
    .single();
  const { data: kitchens } = await db.rpc("catering_request_kitchens", { p_request: requestId });
  if (!request || !kitchens) return;
  for (const k of kitchens) {
    const to = await ownerEmail(k.owner_id);
    if (!to) continue;
    await sendEmail({
      to,
      subject: `Catering request: ${request.guests} guests in ${cityLabel(request.city)} on ${eventDateLabel(request.event_on)}`,
      idempotencyKey: `catering-request/${requestId}/${k.vendor_id}`,
      text: [
        `A customer is looking for catering, and ${k.business_name} delivers there.`,
        [
          `Request ${request.code}`,
          `When: ${eventDateLabel(request.event_on)}, food by ${timeLabel(request.deliver_at.slice(0, 5))}`,
          `Where: ${cityLabel(request.city)}`,
          `Guests: ${request.guests}`,
          request.diets.length ? `Diets: ${request.diets.join(", ")}` : null,
          request.budget_cents ? `Budget: about ${formatCents(request.budget_cents)}` : null,
          request.details ? `Details: ${request.details}` : null,
        ]
          .filter(Boolean)
          .join("\n"),
        `If you'd like to cater it, send a quote: ${site.url}/kitchen/catering`,
        "You'll get the customer's name, phone and address once they accept and pay.",
      ].join("\n\n"),
    });
  }
}

/** Customer: close an open request. */
export async function closeCateringRequest(form: FormData) {
  const id = String(form.get("requestId") ?? "");
  const supabase = await createSessionClient();
  await supabase.rpc("close_my_catering_request", { p_request: id });
  revalidatePath(`/account/catering/${id}`);
  revalidatePath("/account");
}

/** Kitchen: switch catering on or off. */
export async function setOffersCatering(form: FormData) {
  const own = await kitchenOrNull();
  if (!own?.kitchen) return;
  await own.supabase
    .from("vendors")
    .update({ offers_catering: form.get("on") === "true" })
    .eq("id", own.kitchen.id);
  revalidatePath("/kitchen/catering");
}

/** Hours a kitchen can pick for free cancellation of a catering booking (12 hours to 14 days). */
const CANCEL_HOURS = new Set<number>(CANCEL_WINDOWS.map((w) => w.hours));

/** Kitchen: how long before the delivery a customer can still cancel a catering booking for a full refund. */
export async function setCateringCancelHours(form: FormData) {
  const hours = Number(form.get("hours"));
  const own = await kitchenOrNull();
  if (!own?.kitchen || !CANCEL_HOURS.has(hours)) return;
  await own.supabase.from("vendors").update({ catering_cancel_hours: hours }).eq("id", own.kitchen.id);
  revalidatePath("/kitchen/catering");
}

/** Kitchen: send or change a quote; the customer is emailed. */
export async function sendCateringQuote(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form, []);
  const parsed = cateringQuoteSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", errors: fieldErrors(parsed.error.issues), values: raw as FormState["values"] };
  }
  const own = await kitchenOrNull();
  if (!own?.kitchen)
    return { status: "error", message: "Please sign in again.", values: raw as FormState["values"] };
  const q = parsed.data;
  const { data: quoteId, error } = await own.supabase.rpc("send_catering_quote", {
    p_request: q.requestId,
    p_food_cents: q.food,
    p_delivery_fee_cents: q.deliveryFee,
    p_menu: q.menu,
    p_valid_until: q.validUntil,
  });
  if (error || !quoteId) {
    return {
      status: "error",
      message: dbMessage(error, "We could not send your quote. Please try again.", "catering.quote_failed"),
      values: raw as FormState["values"],
    };
  }
  await emailCustomerQuote(quoteId);
  revalidatePath("/kitchen/catering");
  redirect("/kitchen/catering?quoted=1");
}

async function emailCustomerQuote(quoteId: string) {
  const db = createServiceClient();
  const { data: quote } = await db
    .from("catering_quotes")
    .select(
      "version, food_cents, delivery_fee_cents, valid_until, vendors(business_name), catering_requests(id, code, customer_id, guests, event_on)",
    )
    .eq("id", quoteId)
    .single();
  const request = quote?.catering_requests;
  if (!quote || !request?.customer_id) return;
  const to = await ownerEmail(request.customer_id);
  if (!to) return;
  const kitchen = quote.vendors?.business_name ?? "A kitchen";
  await sendEmail({
    to,
    subject: `${kitchen} quoted ${formatCents(quote.food_cents + quote.delivery_fee_cents)} for your event`,
    idempotencyKey: `catering-quote/${quoteId}/${quote.version}`,
    text: [
      `${kitchen} sent ${quote.version > 1 ? "a new" : "a"} quote for your catering request ${request.code} (${request.guests} guests on ${eventDateLabel(request.event_on)}): ${formatCents(quote.food_cents)} for the food${quote.delivery_fee_cents ? ` and ${formatCents(quote.delivery_fee_cents)} delivery` : ", delivery included"}.`,
      `You can accept it until ${eventDateLabel(quote.valid_until)}. See the menu and compare quotes: ${site.url}/account/catering/${request.id}`,
      "When you accept, you pay the full amount online and the order is between you and the kitchen.",
    ].join("\n\n"),
  });
}

/** Kitchen: withdraw a quote not yet accepted. */
export async function withdrawCateringQuote(form: FormData) {
  const own = await kitchenOrNull();
  if (!own?.kitchen) return;
  await own.supabase.rpc("withdraw_catering_quote", { p_quote: String(form.get("quoteId") ?? "") });
  revalidatePath("/kitchen/catering");
}

/**
 * Customer: accept a quote and pay for it in full on Stripe Checkout. Earlier unpaid checkouts for the same
 * request are expired on Stripe first, so only one can ever be paid.
 */
export async function acceptCateringQuote(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formDataToObject(form, []);
  const values = raw as FormState["values"];
  const parsed = acceptQuoteSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error.issues), values };
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return { status: "error", message: "Please sign in again.", values };
  if (!stripeReady()) {
    return {
      status: "error",
      message: "Online payment isn't switched on yet. Please check back soon.",
      values,
    };
  }
  if (!(await allowRequest("checkout", 10, 900))) {
    return { status: "error", message: "Too many attempts. Please try again in a few minutes.", values };
  }
  const a = parsed.data;
  const service = createServiceClient();

  // The quote must answer one of this customer's own requests before we touch any checkout (row-level security
  // shows customers only quotes on their requests).
  const { data: mine } = await supabase
    .from("catering_quotes")
    .select("id, catering_requests!inner(customer_id)")
    .eq("id", a.quoteId)
    .eq("catering_requests.customer_id", user.id)
    .maybeSingle();
  if (!mine) return { status: "error", message: "This quote is no longer available.", values };
  const { data: pending } = await service.rpc("catering_pending_checkouts", { p_quote: a.quoteId });
  for (const p of pending ?? []) {
    if (!p.stripe_checkout_session_id) continue;
    try {
      const s = await stripe().checkout.sessions.retrieve(p.stripe_checkout_session_id);
      if (s.status === "complete") {
        return { status: "error", message: "You've already paid for this event. Check My orders.", values };
      }
      if (s.status === "open") await stripe().checkout.sessions.expire(s.id);
    } catch (e) {
      logError("catering.expire_session_failed", { orderId: p.order_id, error: e });
      return { status: "error", message: "We could not start the payment. Please try again.", values };
    }
  }

  const { data: orderId, error } = await supabase.rpc("accept_catering_quote", {
    p_quote: a.quoteId,
    p_customer_name: a.name,
    p_phone: a.phone,
    p_address: a.address,
    p_notes: a.notes ?? "",
  });
  if (error || !orderId) {
    return {
      status: "error",
      message: dbMessage(
        error,
        "We could not start your booking. Please try again.",
        "catering.accept_failed",
      ),
      values,
    };
  }

  const { data: details } = await supabase.rpc("checkout_details", { p_order: orderId });
  const order = details?.[0] as CheckoutOrder | undefined;
  let url: string | null = null;
  try {
    if (!order?.stripe_account_id) throw new Error("kitchen has no Stripe account");
    const session = await stripe().checkout.sessions.create(
      checkoutSessionParams(order, { siteUrl: site.url, email: user.email, now: new Date() }),
      { idempotencyKey: `checkout-${orderId}` },
    );
    await service.from("orders").update({ stripe_checkout_session_id: session.id }).eq("id", orderId);
    url = session.url;
  } catch (e) {
    logError("checkout session failed", { orderId, error: e });
  }
  if (!url) {
    await service.rpc("cancel_unpaid_order", { p_order: orderId });
    return { status: "error", message: "We could not reach the payment page. Please try again.", values };
  }
  redirect(url);
}
