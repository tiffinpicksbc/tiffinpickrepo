import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ContractForm } from "@/components/admin/contract-form";
import { ContractText } from "@/components/legal/contract-text";
import { Button } from "@/components/ui/button";
import { contractDraft } from "@/lib/legal/kitchen-contract";
import { requireAdmin } from "@/server/admin/auth";
import { sendContract, withdrawContract } from "@/server/actions/kitchen-contracts";

export const metadata: Metadata = { title: "Kitchen contract" };

type Params = Promise<{ id: string }>;

export default function KitchenContractPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Contract params={params} />
    </Suspense>
  );
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-CA", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Vancouver",
  });

const STATUS = {
  draft: "Draft",
  sent: "Waiting for the kitchen to sign",
  signed: "Signed",
  withdrawn: "Withdrawn",
};

/** Founder, 2026-12-23: a contract for each kitchen, editable here before it is sent, signed by the kitchen. */
async function Contract({ params }: { params: Params }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await requireAdmin();
  const [{ data: k }, { data: terms }, { data: contracts }] = await Promise.all([
    supabase.from("vendors").select("id, business_name").eq("id", id).maybeSingle(),
    supabase.rpc("vendor_terms", { p_vendor: id }),
    supabase.from("kitchen_contracts").select("*").eq("vendor_id", id).order("version", { ascending: false }),
  ]);
  if (!k) notFound();
  const all = contracts ?? [];
  const open = all.find((c) => c.status === "draft" || c.status === "sent");
  const earlier = all.filter((c) => c !== open);
  const fresh = terms?.[0] ? contractDraft({ name: k.business_name }, terms[0]) : null;

  return (
    <div className="max-w-3xl space-y-8">
      <Link href={`/admin/kitchens/${k.id}`} className="text-sm font-semibold text-brand underline">
        ← {k.business_name}
      </Link>
      <div>
        <h1 className="text-3xl font-bold">Contract</h1>
        <p className="mt-2 text-muted">
          Start from the standard agreement and this kitchen&apos;s own terms, change anything, then send it.
          The owner reads and signs it in their kitchen portal. It stays a draft for a lawyer to review: every
          copy says so.
        </p>
      </div>

      {!open && fresh && (
        <section aria-labelledby="new-heading" className="space-y-4">
          <h2 id="new-heading" className="text-xl font-bold">
            {all.length === 0 ? "Write this kitchen's contract" : "Write a new version"}
          </h2>
          <ContractForm vendorId={k.id} title={fresh.title} body={fresh.body} />
        </section>
      )}

      {open?.status === "draft" && (
        <section aria-labelledby="draft-heading" className="space-y-4">
          <h2 id="draft-heading" className="text-xl font-bold">
            Version {open.version}: draft
          </h2>
          <ContractForm vendorId={k.id} id={open.id} title={open.title} body={open.body} />
          <div className="flex flex-wrap gap-3 border-t border-line pt-4">
            <form action={sendContract}>
              <input type="hidden" name="id" value={open.id} />
              <input type="hidden" name="vendorId" value={k.id} />
              <Button type="submit">Send to the kitchen</Button>
            </form>
            <form action={withdrawContract}>
              <input type="hidden" name="id" value={open.id} />
              <input type="hidden" name="vendorId" value={k.id} />
              <Button type="submit" variant="secondary">
                Discard draft
              </Button>
            </form>
          </div>
          <p className="text-sm text-muted">
            Save your changes before sending. Once sent the text can&apos;t change.
          </p>
        </section>
      )}

      {open?.status === "sent" && (
        <section aria-labelledby="sent-heading" className="space-y-4">
          <h2 id="sent-heading" className="text-xl font-bold">
            Version {open.version}: {STATUS.sent.toLowerCase()}
          </h2>
          <p>
            Sent {open.sent_at && when(open.sent_at)}. The owner was emailed a link to their kitchen portal.
          </p>
          <form action={withdrawContract}>
            <input type="hidden" name="id" value={open.id} />
            <input type="hidden" name="vendorId" value={k.id} />
            <Button type="submit" variant="secondary">
              Withdraw, to send a corrected version
            </Button>
          </form>
          <ContractText title={open.title} body={open.body} />
        </section>
      )}

      {earlier.length > 0 && (
        <section aria-labelledby="earlier-heading" className="space-y-3">
          <h2 id="earlier-heading" className="text-xl font-bold">
            Earlier versions
          </h2>
          {earlier.map((c) => (
            <details key={c.id} className="rounded-2xl border border-line p-4">
              <summary className="cursor-pointer font-semibold">
                Version {c.version}: {STATUS[c.status]}
                {c.status === "signed" && c.signed_at && ` by ${c.signed_name} on ${when(c.signed_at)}`}
                {c.status === "withdrawn" && c.withdrawn_at && ` on ${when(c.withdrawn_at)}`}
              </summary>
              <div className="mt-4">
                <ContractText title={c.title} body={c.body} />
              </div>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
