"use client";

import { loadConnectAndInitialize } from "@stripe/connect-js";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/** Asks our server for a fresh Account Session client secret. Only the secret reaches the browser. */
async function fetchClientSecret(): Promise<string> {
  const response = await fetch("/kitchen/payouts/session", { method: "POST" });
  const body = (await response.json().catch(() => ({}))) as { clientSecret?: string; error?: string };
  if (!response.ok || !body.clientSecret)
    throw new Error(body.error ?? "Payout setup is unavailable right now.");
  return body.clientSecret;
}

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
  // Each try mounts a fresh form, so "Try again" starts over cleanly.
  const [attempt, setAttempt] = useState(0);
  if (!open) {
    return (
      <Button type="button" onClick={() => setOpen(true)}>
        Add my bank details
      </Button>
    );
  }
  return (
    <EmbeddedOnboarding
      key={attempt}
      publishableKey={publishableKey}
      onRetry={() => setAttempt((n) => n + 1)}
    />
  );
}

function EmbeddedOnboarding({ publishableKey, onRetry }: { publishableKey: string; onRetry: () => void }) {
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
        fetchClientSecret().catch((e: Error) => {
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
    onboarding.setCollectionOptions({ fields: "eventually_due", futureRequirements: "include" });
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
  }, [publishableKey, router]);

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
