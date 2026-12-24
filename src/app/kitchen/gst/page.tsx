import type { Metadata } from "next";
import { Suspense } from "react";
import { GstForm } from "@/components/kitchen/gst-form";
import { KitchenSubpage, Panel } from "@/components/kitchen/subpage";
import { rateLabel } from "@/lib/marketplace/gst";
import { requireMyKitchen } from "@/server/kitchen/auth";
import { createServiceClient } from "@/server/supabase/service";

export const metadata: Metadata = { title: "GST" };

export default function KitchenGstPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Gst />
    </Suspense>
  );
}

// Founder, 2026-12-24: each kitchen decides whether it charges GST. We only add what the kitchen asks for; whether
// it must register is between the kitchen and the CRA, so the page points there and never says what applies.
async function Gst() {
  const { kitchen } = await requireMyKitchen();
  const { data: settings } = await createServiceClient()
    .from("platform_settings")
    .select("gst_rate_bps")
    .single();
  const rate = rateLabel(settings?.gst_rate_bps ?? 500);

  return (
    <KitchenSubpage
      title="GST"
      intro="If your kitchen is registered for GST, enter your GST number and switch GST on. If it isn't, leave it off: customers then pay your prices with no GST added."
    >
      <Panel id="gst-heading" title="Your GST">
        <GstForm gstNumber={kitchen.gst_number ?? ""} chargesGst={kitchen.charges_gst} rate={rate} />
      </Panel>
      <Panel id="how-heading" title="How it works">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            With GST on, each new order adds {rate} GST on the food and delivery. Customers see it before they
            pay, and their receipt shows it with your GST number.
          </li>
          <li>
            The GST is paid out to you with the rest of the order money. Our commission is worked out on the
            food only, never on the GST.
          </li>
          <li>You file your GST returns and send the GST to the Canada Revenue Agency yourself.</li>
          <li>
            Orders already placed keep the GST they were placed with. Changing this affects new orders only.
          </li>
          <li>
            Not sure whether you need to register? Small businesses usually don&apos;t have to until their
            sales pass $30,000 over four calendar quarters, but check with the{" "}
            <a
              href="https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/gst-hst-businesses/when-register-charge.html"
              className="font-semibold text-brand underline"
              rel="noopener"
            >
              Canada Revenue Agency
            </a>{" "}
            or an accountant.
          </li>
        </ul>
      </Panel>
    </KitchenSubpage>
  );
}
