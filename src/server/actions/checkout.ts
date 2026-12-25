"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { checkoutSessionParams, type CheckoutOrder } from "@/lib/stripe/checkout";
import { site } from "@/lib/site";
import { orderFormSchema } from "@/lib/validation/checkout";
import type { FormState } from "@/server/actions/form-state";
import { allowRequest } from "@/server/rate-limit";
import { stripe, stripeReady } from "@/server/stripe/client";
import { createServiceClient } from "@/server/supabase/service";
import { createSessionClient } from "@/server/supabase/session";
import { logError } from "@/lib/log";
import { KITCHEN_LINK_COOKIE, isKitchenInviteCode } from "@/lib/marketplace/kitchen-link";

const FIELDS = [
  "planId",
  "name",
  "phone",
  "city",
  "address",
  "notes",
  "startsOn",
  "gift",
  "giftFrom",
  "giftEmail",
  "giftMessage",
] as const;

/**
 * Places the order (priced and scheduled by the database, slots held) and sends the customer to Stripe
 * Checkout. Nothing is charged here: the webhook marks the order paid.
 */
export async function placeOrder(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = Object.fromEntries(FIELDS.map((k) => [k, String(form.get(k) ?? "")]));
  const parsed = orderFormSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message;
    return { status: "error", errors, values: raw };
  }
  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) {
    return { status: "error", message: "Please sign in again to order.", values: raw };
  }
  if (!stripeReady()) {
    return {
      status: "error",
      message: "Online payment isn't switched on yet. Please check back soon.",
      values: raw,
    };
  }
  if (!(await allowRequest("checkout", 10, 900))) {
    return { status: "error", message: "Too many attempts. Please try again in a few minutes.", values: raw };
  }

  const f = parsed.data;
  // Came through a kitchen's own link (still remembered): counts if nothing was decided for this kitchen yet.
  const link = (await cookies()).get(KITCHEN_LINK_COOKIE)?.value;
  if (link && isKitchenInviteCode(link)) {
    const { error: linkError } = await supabase.rpc("note_kitchen_link", { p_code: link });
    if (linkError) logError("note_kitchen_link failed", { code: linkError.code });
  }
  const { data: orderId, error } = await supabase.rpc("place_order", {
    p_plan: f.planId,
    p_customer_name: f.name,
    p_phone: f.phone,
    p_city: f.city,
    p_address: f.address,
    p_notes: f.notes ?? "",
    p_starts_on: f.startsOn,
    ...(f.gift && {
      p_gift_from: f.giftFrom,
      p_gift_email: f.giftEmail,
      p_gift_message: f.giftMessage,
    }),
  });
  if (error || !orderId) {
    // P0001 messages are written for customers; anything else is ours.
    const message =
      error?.code === "P0001" ? error.message : "We could not start your order. Please try again.";
    if (error?.code !== "P0001")
      logError("place_order failed", { code: error?.code, message: error?.message });
    return { status: "error", message, values: raw };
  }

  const { data: details } = await supabase.rpc("checkout_details", { p_order: orderId });
  const order = details?.[0] as CheckoutOrder | undefined;
  const service = createServiceClient();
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
    return {
      status: "error",
      message: "We could not reach the payment page. Please try again.",
      values: raw,
    };
  }
  redirect(url);
}
