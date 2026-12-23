import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProspectEmailForm } from "@/components/admin/prospect-email-form";
import { invitationDraft, outreachFooter } from "@/lib/prospects/email";
import { NO_EMAIL, PROSPECT_STATUS_LABEL, type ProspectStatus } from "@/lib/prospects/status";
import { site } from "@/lib/site";
import { requireAdmin } from "@/server/admin/auth";

export const metadata: Metadata = { title: "Email a prospect" };

type Params = Promise<{ id: string }>;

export default function EmailProspectPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <EmailProspect params={params} />
    </Suspense>
  );
}

const sentOn = (iso: string) =>
  new Date(iso).toLocaleString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Vancouver",
  });

async function EmailProspect({ params }: { params: Params }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireAdmin();
  const [{ data: p }, { data: settings }, { data: sent }] = await Promise.all([
    supabase
      .from("kitchen_prospects")
      .select("id, name, email, status, unsubscribe_token")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("platform_settings").select("business_mailing_address").maybeSingle(),
    supabase
      .from("prospect_emails")
      .select("id, to_email, subject, sent_at")
      .eq("prospect_id", id)
      .order("sent_at", { ascending: false }),
  ]);
  if (!p) notFound();
  const blocked = NO_EMAIL.includes(p.status as ProspectStatus);
  const address = settings?.business_mailing_address ?? null;
  const draft = invitationDraft(p.name, site.url);
  const footer = outreachFooter(
    address ?? "[your mailing address]",
    site.contactEmail,
    site.url,
    `${site.url}/stop-emails?t=…`,
  );

  return (
    <div className="max-w-3xl space-y-6">
      <p className="text-sm">
        <Link href="/admin/prospects" className="underline">
          Back to prospects
        </Link>
      </p>
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Email {p.name}</h1>
        <p className="mt-1 text-muted">
          Sent from hello@tiffinpicks.ca; replies come to that inbox. Only email an address the business
          published itself, and only once or twice: if they don&apos;t answer, leave it.
        </p>
      </div>

      {sent && sent.length > 0 && (
        <section aria-labelledby="sent-heading" className="rounded-2xl border border-line p-4">
          <h2 id="sent-heading" className="font-semibold">
            Already sent
          </h2>
          <ul className="mt-2 space-y-1 text-sm">
            {sent.map((m) => (
              <li key={m.id}>
                {sentOn(m.sent_at)}, to {m.to_email}: {m.subject}
              </li>
            ))}
          </ul>
        </section>
      )}

      {blocked ? (
        <p role="status" className="rounded-xl border border-line p-4">
          Not emailing: this business is marked &ldquo;{PROSPECT_STATUS_LABEL[p.status as ProspectStatus]}
          &rdquo;.
        </p>
      ) : (
        <>
          {!address && (
            <p role="alert" className="rounded-xl border border-danger p-4 text-danger">
              Add the business mailing address on the{" "}
              <Link href="/admin/prospects#emails" className="underline">
                Prospects page
              </Link>{" "}
              before sending.
            </p>
          )}
          <ProspectEmailForm
            id={p.id}
            to={p.email ?? ""}
            subject={draft.subject}
            message={draft.message}
            footer={footer}
            ready={!!address}
          />
        </>
      )}
    </div>
  );
}
