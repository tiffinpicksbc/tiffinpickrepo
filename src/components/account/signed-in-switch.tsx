import { Suspense, type ReactNode } from "react";
import { waitlistAccount } from "@/server/waitlist-account";

/**
 * Shows `signedIn` to a logged-in person and `signedOut` to everyone else, so nobody who is logged in is asked to sign
 * up again (founder, 2026-12-24). Visitors see `signedOut` while it streams in.
 */
export function SignedInSwitch({ signedIn, signedOut }: { signedIn: ReactNode; signedOut: ReactNode }) {
  return (
    <Suspense fallback={signedOut}>
      <Switch signedIn={signedIn} signedOut={signedOut} />
    </Suspense>
  );
}

async function Switch({ signedIn, signedOut }: { signedIn: ReactNode; signedOut: ReactNode }) {
  return (await waitlistAccount()) ? signedIn : signedOut;
}
