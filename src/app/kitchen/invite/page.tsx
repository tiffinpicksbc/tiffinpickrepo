import type { Metadata } from "next";
import { Suspense } from "react";
import { KitchenInviteLink } from "@/components/kitchen/kitchen-invite-link";
import { PrintButton } from "@/components/kitchen/print-button";
import { QrCode } from "@/components/kitchen/qr-code";
import { KitchenSubpage, Panel } from "@/components/kitchen/subpage";
import { describeCommissionModel } from "@/lib/marketplace/kitchen-link";
import { site } from "@/lib/site";
import { requireMyKitchen } from "@/server/kitchen/auth";
import { commissionModel } from "@/server/commission-model";

export const metadata: Metadata = { title: "Invite your customers" };

export default function KitchenInvitePage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Invite />
    </Suspense>
  );
}

/** Founder, 2026-12-25: a kitchen's own link and QR code; customers who join through it pay a lower commission. */
async function Invite() {
  const { supabase, kitchen } = await requireMyKitchen();
  const [{ data: code }, model, { data: sources }] = await Promise.all([
    supabase.rpc("my_kitchen_invite_code", { p_vendor: kitchen.id }),
    commissionModel(),
    supabase.from("customer_sources").select("source").eq("vendor_id", kitchen.id),
  ]);
  const url = code ? `${site.url}/k/${code}` : null;
  const own = (sources ?? []).filter((s) => s.source === "kitchen").length;
  const found = (sources ?? []).length - own;

  return (
    <KitchenSubpage
      title="Invite your customers"
      intro="Share your own link or QR code with the customers you already have: WhatsApp, Instagram, a flyer in every tiffin."
    >
      <Panel id="link-heading" title="Your link">
        {url ? (
          <div className="grid gap-6 sm:grid-cols-[auto_1fr] sm:items-start">
            <div data-print className="space-y-3 text-center">
              <QrCode text={url} label={`QR code for ${kitchen.business_name} on Tiffin Picks`} />
              <p className="hidden font-semibold print:block">
                Order {kitchen.business_name} on Tiffin Picks: scan with your phone camera.
              </p>
            </div>
            <div className="space-y-4">
              <KitchenInviteLink url={url} kitchen={kitchen.business_name} />
              <PrintButton label="Print the QR code" />
            </div>
          </div>
        ) : (
          <p className="text-muted">Your link couldn&apos;t be made just now. Please reload the page.</p>
        )}
      </Panel>

      <Panel id="rates-heading" title="What you pay">
        <ul className="list-disc space-y-2 pl-5">
          {describeCommissionModel(model, kitchen.commission_bps).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted">
          Each customer is counted once for your kitchen, by whichever came first. The rate is fixed on each
          order when it is paid.
        </p>
        <p className="mt-2 text-sm font-semibold">
          So far: {own} {own === 1 ? "customer" : "customers"} through your link, {found} found by Tiffin
          Picks.
        </p>
      </Panel>
    </KitchenSubpage>
  );
}
