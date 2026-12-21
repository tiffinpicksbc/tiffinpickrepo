import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/draft-banner";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy policy (draft)",
  description:
    "How Tiffin Picks collects, uses and protects personal information. Draft pending legal review.",
  alternates: { canonical: "/privacy" },
};

// TODO(legal): a BC lawyer must review and replace this outline (PIPEDA / BC PIPA, CASL).
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <p>Outline of the topics the final policy will cover, with what the waitlist currently does.</p>

      <h2>What we collect on the waitlist</h2>
      <ul>
        <li>
          Students: email, optional first name, the first 3 characters of your postal code or your nearest
          campus, diet, cuisine preferences, budget range, preferred start date and optional phone number.
        </li>
        <li>
          Kitchens: business and contact name, email, phone, cuisines, delivery areas, self-reported permit
          status, delivery and capacity details.
        </li>
        <li>Email consent: whether you agreed to emails, the exact wording you agreed to and when.</li>
      </ul>

      <h2>Why we collect it</h2>
      <p>
        To measure demand for tiffin in each area, to decide where to launch first, to match kitchens with
        student demand and, only if you agree, to email you.
      </p>

      <h2>Where it is stored</h2>
      <p>
        On servers in Canada (Supabase, Canada Central region). Our website host (Cloudflare) may process
        request data outside Canada. Emails we send, such as sign-in links and replies to your messages, pass
        through our email provider (Resend), which may store them outside Canada. [TO CONFIRM WITH COUNSEL]
      </p>

      <h2>Analytics</h2>
      <p>We use privacy-friendly analytics that do not use cookies or track you across sites.</p>

      <h2>Your choices</h2>
      <p>
        You can ask to see, correct or delete your information, or withdraw email consent, by writing to{" "}
        <a className="font-semibold text-saffron underline" href={`mailto:${site.contactEmail}`}>
          {site.contactEmail}
        </a>
        .
      </p>

      <h2>Still to be written by counsel</h2>
      <ul>
        <li>Retention periods, safeguards, service providers and cross-border transfers.</li>
        <li>Privacy officer contact and complaint process.</li>
        <li>Payment and order data once the marketplace launches.</li>
      </ul>
    </LegalPage>
  );
}
