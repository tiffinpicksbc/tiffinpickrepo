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
  if (!open) {
    return (
      <Button type="button" onClick={() => setOpen(true)}>
        Set up payouts with Stripe
      </Button>
    );
  }
  return <EmbeddedOnboarding publishableKey={publishableKey} />;
}

function EmbeddedOnboarding({ publishableKey }: { publishableKey: string }) {
  const banner = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // The server only renders this with a valid pk_test_ key, so initialising cannot fail here; session errors
    // surface through fetchClientSecret.
    const instance = loadConnectAndInitialize({
      publishableKey,
      fetchClientSecret: () =>
        fetchClientSecret().catch((e: Error) => {
          setError(e.message);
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
      {error && (
        <p role="alert" className="rounded-xl border border-danger bg-surface p-4 text-danger">
          {error}
        </p>
      )}
      <div ref={banner} />
      <div ref={form} aria-label="Stripe payout setup" role="region" className="min-h-40" />
    </div>
  );
}
