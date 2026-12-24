import { Suspense } from "react";
import type { CityOption } from "@/lib/constants/cities";
import { launchCreditText } from "@/lib/marketplace/credits";
import { creditRules } from "@/server/kitchens";
import { waitlistAccount } from "@/server/waitlist-account";
import { CustomerWaitlistForm } from "./customer-waitlist-form";

type Props = { defaultCity?: string; cities: readonly CityOption[] };

/**
 * The waitlist form, knowing who is signed in. Visitors get the ordinary form straight away; a signed-in customer's
 * version streams in without asking for their email again.
 */
export function WaitlistSignup(props: Props) {
  return (
    <Suspense fallback={<CustomerWaitlistForm {...props} />}>
      <SignedIn {...props} />
    </Suspense>
  );
}

async function SignedIn(props: Props) {
  const [account, rules] = await Promise.all([waitlistAccount(), creditRules()]);
  return <CustomerWaitlistForm {...props} account={account} promo={launchCreditText(rules)} />;
}
