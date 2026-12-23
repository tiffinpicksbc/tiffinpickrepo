"use client";

import { loadConnectAndInitialize } from "@stripe/connect-js";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/** Asks our server for a fresh Account Session client secret. Only the secret reaches the browser. */
async function fetchClientSecret(runsAs: RunsAs): Promise<string> {
  const response = await fetch("/kitchen/payouts/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ runsAs }),
  });
  const body = (await response.json().catch(() => ({}))) as { clientSecret?: string; error?: string };
  if (!response.ok || !body.clientSecret)
    throw new Error(body.error ?? "Payout setup is unavailable right now.");
  return body.clientSecret;
}

type RunsAs = "individual" | "company";

const RUNS_AS: { value: RunsAs; label: string; hint: string }[] = [
  { value: "individual", label: "Just me", hint: "Most home kitchens" },
  { value: "company", label: "A registered company", hint: "You have a business number" },
];

/** What to have ready, so nothing in Stripe's form is a surprise. */
const NEEDS: Record<RunsAs, string[]> = {
  individual: [
    "Your first and last name, exactly as on your ID",
    "Your date of birth",
    "Your home address and phone number",
    "Your bank's transit, institution and account numbers (on a void cheque or in your banking app)",
    "Sometimes: a photo of your ID (driver's licence or passport) and a selfie, if Stripe can't confirm it's you",
  ],
  company: [
    "Your company's legal name and business number",
    "Your own first and last name as on your ID, date of birth, home address and job title",
    "The company bank account's transit, institution and account numbers",
    "Sometimes: a photo of your ID and a selfie, if Stripe can't confirm it's you",
  ],
};

/**
 * Stripe's embedded onboarding (identity and bank details) and its notification banner, styled like the rest of
 * the portal. When the owner leaves the form, the kitchen's status is re-read from Stripe; the webhook keeps it
 * current after that.
 */
export function StripeOnboarding({
  publishableKey,
  started,
}: {
  publishableKey: string;
  /** A Stripe account exists already: show the form straight away. */
  started: boolean;
}) {
  const [open, setOpen] = useState(started);
  const [runsAs, setRunsAs] = useState<RunsAs>("individual");
  // Each try mounts a fresh form, so "Try again" starts over cleanly.
  const [attempt, setAttempt] = useState(0);
  if (!open) {
    return (
      <div className="space-y-5">
        <fieldset>
          <legend className="font-semibold">Who runs your kitchen?</legend>
          <div className="mt-2 space-y-2">
            {RUNS_AS.map((o) => (
              <label
                key={o.value}
                className="flex min-h-12 items-start gap-3 rounded-xl border border-line p-3"
              >
                <input
                  type="radio"
                  name="runs-as"
                  value={o.value}
                  checked={runsAs === o.value}
                  onChange={() => setRunsAs(o.value)}
                  className="mt-1 size-5 accent-brand"
                />
                <span>
                  <span className="block font-semibold">{o.label}</span>
                  <span className="block text-sm text-muted">{o.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <h3 className="font-semibold">Have these ready</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
            {NEEDS[runsAs].map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
        <Button type="button" onClick={() => setOpen(true)}>
          Add my bank details
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-brand-soft p-4">
        Fill in every box unless it says optional. If a part says <strong>Incomplete</strong>, open it, fill
        in what&apos;s missing and press <strong>Submit</strong>. You can stop and come back any time.
      </p>
      <EmbeddedOnboarding
        key={attempt}
        publishableKey={publishableKey}
        runsAs={runsAs}
        onRetry={() => setAttempt((n) => n + 1)}
      />
    </div>
  );
}

function EmbeddedOnboarding({
  publishableKey,
  runsAs,
  onRetry,
}: {
  publishableKey: string;
  /** Used only when the kitchen's account is first created. */
  runsAs: RunsAs;
  onRetry: () => void;
}) {
  const banner = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // The server only renders this with a valid pk_test_ key, so initialising cannot fail here; session errors
    // surface through fetchClientSecret.
    const instance = loadConnectAndInitialize({
      publishableKey,
      fetchClientSecret: () =>
        fetchClientSecret(runsAs).catch((e: Error) => {
          setFailed(true);
          throw e;
        }),
      locale: "en-CA",
      appearance: {
        overlays: "dialog",
        variables: {
          colorPrimary: "#0e6b4f",
          colorText: "#18181b",
          colorSecondaryText: "#52525b",
          colorBorder: "#e7e5e2",
          colorDanger: "#b42318",
          fontFamily: "Inter, system-ui, sans-serif",
          borderRadius: "12px",
          buttonBorderRadius: "12px",
        },
      },
    });
    const notifications = instance.create("notification-banner");
    const onboarding = instance.create("account-onboarding");
    onboarding.setPrivacyPolicyUrl(`${window.location.origin}/privacy`);
    // Ask only what Stripe needs now (founder, 2026-12-23: the ID photo and selfie up front put kitchens off). If Stripe
    // needs more later, the notification banner and stripe_details_due bring the owner back.
    onboarding.setCollectionOptions({ fields: "currently_due", futureRequirements: "omit" });
    onboarding.setOnExit(async () => {
      await fetch("/kitchen/payouts/sync", { method: "POST" }).catch(() => undefined);
      router.refresh();
    });
    banner.current?.replaceChildren(notifications);
    form.current?.replaceChildren(onboarding);
    return () => {
      notifications.remove();
      onboarding.remove();
    };
  }, [publishableKey, router, runsAs]);

  return (
    <div className="space-y-4">
      {failed && (
        <div role="alert" className="space-y-3 rounded-xl border border-line bg-surface p-4">
          <p className="font-semibold">The bank details form didn&apos;t open.</p>
          <p className="text-muted">
            Please try again. If it keeps happening, email hello@tiffinpicks.ca and we&apos;ll help.
          </p>
          <Button type="button" variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        </div>
      )}
      {/* Stripe's own error boxes are technical; while the form can't load, only our message shows. */}
      <div className={failed ? "hidden" : "space-y-4"}>
        <div ref={banner} />
        <div ref={form} aria-label="Bank details" role="region" className="min-h-40" />
      </div>
    </div>
  );
}
