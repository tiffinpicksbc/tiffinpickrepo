// Pure helpers for Stripe v2 connected accounts. Kitchens are "recipient" accounts: Tiffin Picks takes the
// customer's payment and transfers each kitchen its share, so the kitchen needs the stripe_transfers capability.

export type V2Account = {
  id: string;
  configuration?: {
    recipient?: {
      capabilities?: {
        stripe_balance?: { stripe_transfers?: { status?: string }; payouts?: { status?: string } };
      };
    } | null;
  } | null;
};

/** The kitchen can be paid once Stripe has made transfers to it active. */
export const canReceivePayouts = (account: V2Account) =>
  account.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status === "active";

/** Request body that creates a kitchen's account (Express dashboard, Canada, CAD). */
export function newKitchenAccount(kitchen: { id: string; business_name: string }, email?: string) {
  return {
    contact_email: email,
    display_name: kitchen.business_name,
    dashboard: "express",
    identity: { country: "ca" },
    configuration: {
      recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } },
    },
    defaults: {
      currency: "cad",
      locales: ["en-CA"],
      profile: { product_description: "Home-style Indian meals (tiffin), delivered by the kitchen" },
      responsibilities: { fees_collector: "application", losses_collector: "application" },
    },
    include: ["configuration.recipient"],
    metadata: { vendor_id: kitchen.id },
  };
}

/** Connected-account id a Stripe event is about: thin v2 events name it in related_object. */
export function accountIdFromEvent(event: {
  type: string;
  related_object?: { id?: string; type?: string } | null;
  data?: { object?: { id?: string; object?: string } };
}): string | null {
  if (event.type.startsWith("v2.core.account") && event.related_object?.type === "v2.core.account") {
    return event.related_object.id ?? null;
  }
  if (event.type === "account.updated" && event.data?.object?.object === "account")
    return event.data.object.id ?? null;
  return null;
}
