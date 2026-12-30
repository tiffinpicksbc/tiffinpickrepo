import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProspectEmailForm } from "@/components/admin/prospect-email-form";
import { contactEmail } from "@/lib/prospects/contact";
import { shortCityLabel } from "@/lib/constants/cities";
import {
  cleanOpening,
  invitationDraft,
  OPENING_PROMPT,
  openingFacts,
  outreachFooter,
} from "@/lib/prospects/email";
import { NO_EMAIL, PROSPECT_STATUS_LABEL, type ProspectStatus } from "@/lib/prospects/status";
import { site } from "@/lib/site";
import { TIFFY, TIFFY_REFUSAL_TEXT } from "@/lib/tiffy/answer";
import { requireAdmin } from "@/server/admin/auth";
import { allowRequest } from "@/server/rate-limit";
import { askTiffy } from "@/server/tiffy/ask";

export const metadata: Metadata = { title: "Email a prospect" };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ tiffy?: string }>;

export default function EmailProspectPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <EmailProspect params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Tiffy's opening paragraph from the business's public details, or why there isn't one. */
async function tiffyOpening(p: {
  name: string;
  kind: string;
  cuisine: string | null;
  base_city: string | null;
  serves: string[];
}): Promise<{ opening?: string; note: string }> {
  if (!(await allowRequest("tiffy-prospect", 40, 86_400))) {
    return { note: `${TIFFY} has drafted enough openings today. This is the standard one.` };
  }
  const answer = await askTiffy({
    feature: "admin_draft",
    estimate: 30,
    maxTokens: 200,
    system: OPENING_PROMPT,
    user: openingFacts({
      name: p.name,
      kind: p.kind,
      cuisine: p.cuisine,
      base: p.base_city && shortCityLabel(p.base_city),
      serves: p.serves.map(shortCityLabel),
    }),
  });
  if (!answer.ok) return { note: `${TIFFY_REFUSAL_TEXT[answer.reason]} This is the standard opening.` };
  const opening = cleanOpening(answer.text);
  return opening
    ? { opening, note: `${TIFFY} wrote the first paragraph. Read it, and change anything that isn't right.` }
    : {
        note: `${TIFFY}'s draft didn't pass our checks, so this is the standard opening. Try again for another.`,
      };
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

async function EmailProspect({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ id }, { tiffy }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireAdmin();
  const [{ data: p }, { data: settings }, { data: sent }] = await Promise.all([
    supabase
      .from("kitchen_prospects")
      .select(
        "id, name, email, phone, website, instagram, notes, latest_check, status, unsubscribe_token, kind, cuisine, base_city, serves",
      )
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
  // The saved email, else the one their website showed, else one in the notes (founder, 2026-12-30).
  const writeTo = contactEmail(p);
  const blocked = NO_EMAIL.includes(p.status as ProspectStatus);
  const address = settings?.business_mailing_address ?? null;
  const personal = tiffy === "1" && !blocked ? await tiffyOpening(p) : null;
  const draft = invitationDraft(p.name, site.url, personal?.opening);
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
          <p className="text-sm">
            <Link
              href={`/admin/prospects/${p.id}/email?tiffy=1`}
              className="font-semibold text-brand underline"
            >
              {personal ? `Ask ${TIFFY} again` : `Draft a personal opening with ${TIFFY}`}
            </Link>
          </p>
          {personal && (
            <p role="status" className="rounded-xl bg-brand-soft px-4 py-3 text-sm">
              {personal.note}
            </p>
          )}
          <ProspectEmailForm
            key={draft.message}
            id={p.id}
            to={writeTo?.email ?? ""}
            toNote={
              writeTo && writeTo.from !== "saved"
                ? `Filled in from the ${writeTo.from}. Check it is the business's own published address.`
                : !writeTo
                  ? "No email found for this business. Check their website or Instagram, or use Check for updates."
                  : undefined
            }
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
