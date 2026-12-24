import type { Metadata } from "next";
import { Suspense } from "react";
import { SignContractForm } from "@/components/kitchen/sign-contract-form";
import { KitchenSubpage, Panel } from "@/components/kitchen/subpage";
import { ContractText } from "@/components/legal/contract-text";
import { requireMyKitchen } from "@/server/kitchen/auth";

export const metadata: Metadata = { title: "Your agreement" };

export default function KitchenContractPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Contract />
    </Suspense>
  );
}

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", { dateStyle: "long", timeZone: "America/Vancouver" });

/** The agreement Tiffin Picks sent this kitchen: read and sign it, then keep a copy here. */
async function Contract() {
  const { supabase, kitchen } = await requireMyKitchen();
  const { data } = await supabase
    .from("kitchen_contracts")
    .select("id, version, title, body, status, sent_at, signed_at, signed_name")
    .eq("vendor_id", kitchen.id)
    .in("status", ["sent", "signed"])
    .order("version", { ascending: false });
  const contracts = data ?? [];
  const toSign = contracts.find((c) => c.status === "sent");
  const signed = contracts.filter((c) => c.status === "signed");

  return (
    <KitchenSubpage
      title="Your agreement"
      intro="The agreement between your kitchen and Tiffin Picks. Read it, ask us anything at hello@tiffinpicks.ca, then sign it here."
    >
      {contracts.length === 0 && (
        <Panel id="none-heading" title="Nothing to sign yet">
          <p>We haven&apos;t sent you an agreement yet. We&apos;ll email you when it&apos;s ready.</p>
        </Panel>
      )}
      {toSign && (
        <div className="space-y-5">
          <ContractText title={toSign.title} body={toSign.body} />
          <Panel id="sign-heading" title="Sign">
            <p className="mb-4 text-muted">Typing your name and ticking the box is your signature.</p>
            <SignContractForm id={toSign.id} />
          </Panel>
        </div>
      )}
      {signed.map((c) => (
        <div key={c.id} className="space-y-3">
          <p role="status" className="rounded-xl bg-brand-soft p-4 font-semibold">
            Signed by {c.signed_name} on {c.signed_at && when(c.signed_at)}.
          </p>
          <ContractText title={c.title} body={c.body} />
        </div>
      ))}
    </KitchenSubpage>
  );
}
