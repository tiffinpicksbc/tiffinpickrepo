import { kitchensHref, whereLabel } from "@/lib/geo/where";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/button";
import { GoogleSignIn } from "@/components/account/google-button";
import { SignUpChoice } from "./sign-up-choice";
import type { CityOption } from "@/lib/constants/cities";
import { CREDIT_OFFER_TERMS, launchCreditText } from "@/lib/marketplace/credits";
import { creditRules } from "@/server/kitchens";
import { waitlistAccount } from "@/server/waitlist-account";

type Props = { city?: string; cities: readonly CityOption[] };

/** Where sign-up continues once the email code is entered: pick a city (pre-selected on city pages). */
export const welcomeHref = (city?: string) => `/account/welcome${city ? `?city=${city}` : ""}`;

/**
 * Sign up (founder, 2026-12-24: no waitlist, "just sign up"), with two choices: "New here? Sign up" (email and details
 * on one screen, then the code) and "Already signed up? Log in" (email, then the code).
 * The email box renders straight away and is never swapped out (that would lose what was typed); for someone signed
 * in, a note streams in before it and hides it with CSS (`peer`).
 */
export function SignUp({ city, cities }: Props) {
  return (
    <div>
      <Suspense fallback={null}>
        <SignedInNote city={city} />
      </Suspense>
      <div className="space-y-4 peer-data-[signed-in]:hidden">
        <Suspense fallback={null}>
          <Promo />
        </Suspense>
        <Suspense fallback={null}>
          <GoogleSignIn next={`/account/welcome?login=google${city ? `&city=${city}` : ""}`} />
        </Suspense>
        <SignUpChoice city={city} cities={cities} />
        <p className="text-sm text-muted">Free, no password. You stay logged in on this device.</p>
      </div>
    </div>
  );
}

async function Promo() {
  const promo = launchCreditText(await creditRules());
  if (!promo) return null;
  return (
    <div>
      <p className="font-semibold text-brand">{promo}</p>
      <p className="mt-1 text-xs text-muted">{CREDIT_OFFER_TERMS}</p>
    </div>
  );
}

async function SignedInNote({ city }: Pick<Props, "city">) {
  const account = await waitlistAccount();
  if (!account) return null;
  const entry = account.entry;
  const label = entry ? whereLabel(entry) : null;
  return (
    <div data-signed-in="" className="peer space-y-4">
      {entry && label ? (
        <>
          <p>
            You&apos;re signed up for <strong>{label}</strong>. Kitchens show up for you as they start
            delivering there.
          </p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href={kitchensHref(entry)}>
              See kitchens {entry.city ? `in ${label}` : "near you"}
            </ButtonLink>
            <ButtonLink
              href={`${welcomeHref(entry.city ?? undefined)}${entry.city ? "&" : "?"}edit=1`}
              variant="secondary"
            >
              Change city
            </ButtonLink>
          </div>
        </>
      ) : (
        <>
          <p>
            Signed in as <strong>{account.email}</strong>. One more step: tell us your city.
          </p>
          <ButtonLink href={welcomeHref(city)}>Pick your city</ButtonLink>
        </>
      )}
    </div>
  );
}
