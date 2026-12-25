"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { logError } from "@/lib/log";
import { site } from "@/lib/site";
import { formDataToObject } from "@/lib/validation/waitlist";
import { sendEmail } from "@/server/email";
import { requireMyKitchen } from "@/server/kitchen/auth";
import { createServiceClient } from "@/server/supabase/service";
import { createSessionClient } from "@/server/supabase/session";

const orderSchema = z.object({ orderId: z.uuid() });

/** Kitchen owner: "I already knew this customer" (claim_own_customer(), audited). The customer is asked to confirm. */
export async function claimOwnCustomer(form: FormData): Promise<void> {
  const parsed = orderSchema.safeParse(formDataToObject(form));
  if (!parsed.success) redirect("/kitchen/orders");
  const { supabase, kitchen } = await requireMyKitchen();
  const { data: customerId, error } = await supabase.rpc("claim_own_customer", {
    p_order: parsed.data.orderId,
  });
  if (error || !customerId) {
    logError("claim_own_customer failed", { code: error?.code });
    redirect("/kitchen/orders?claim=failed");
  }
  const { data } = await createServiceClient().auth.admin.getUserById(customerId);
  const to = data?.user?.email;
  if (to) {
    await sendEmail({
      to,
      subject: `${kitchen.business_name} says you were already their customer`,
      text: [
        "Hello,",
        `${kitchen.business_name} says you were already their customer before you found them on Tiffin Picks. Is that right? Please answer with one tap on My orders:`,
        `${site.url}/account`,
        "Your plan prices stay the same either way. If you say yes, your next orders from this kitchen don't earn Tiffin Picks thank-you credits.",
        "Tiffin Picks",
      ].join("\n\n"),
      idempotencyKey: `kitchen-claim/${kitchen.id}/${customerId}`,
    });
  }
  revalidatePath("/kitchen/orders");
  redirect("/kitchen/orders?claim=sent");
}

const answerSchema = z.object({ vendorId: z.uuid(), answer: z.enum(["yes", "no"]) });

/** Customer: answers a kitchen's claim (answer_kitchen_claim(), audited). */
export async function answerKitchenClaim(form: FormData): Promise<void> {
  const parsed = answerSchema.safeParse(formDataToObject(form));
  if (!parsed.success) redirect("/account");
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("answer_kitchen_claim", {
    p_vendor: parsed.data.vendorId,
    p_yes: parsed.data.answer === "yes",
  });
  if (error) logError("answer_kitchen_claim failed", { code: error.code });
  revalidatePath("/account");
  redirect(`/account?claim=${error ? "failed" : "answered"}`);
}
