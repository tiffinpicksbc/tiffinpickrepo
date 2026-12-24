import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Account deleted", robots: { index: false, follow: false } };

export default function AccountDeletedPage() {
  return (
    <div className="mx-auto max-w-xl px-4 pt-10 pb-16">
      <h1 role="status" className="text-3xl font-bold tracking-tight">
        Your account is deleted
      </h1>
      <p className="mt-3 text-muted">
        Your details are gone and you&apos;re signed out. You&apos;re welcome back any time.
      </p>
      <ButtonLink href="/" variant="secondary" className="mt-6">
        Back to the home page
      </ButtonLink>
    </div>
  );
}
