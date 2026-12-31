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
      <p>Outline of the topics the final policy will cover, with what sign-up currently does.</p>

      <h2>What we collect when you sign up</h2>
      <ul>
        <li>
          Customers: email, city, and optionally your campus and diet. Earlier sign-ups may also include a
          first name, the first 3 characters of a postal code, cuisines, budget, start date and phone number.
        </li>
        <li>
          Kitchens: your name, kitchen name, email, phone, city, the cities you deliver to and self-reported
          permit status.
        </li>
        <li>Email consent: whether you agreed to emails, the exact wording you agreed to and when.</li>
      </ul>

      <h2>Why we collect it</h2>
      <p>
        To measure demand for tiffin in each area, to decide where to launch first, to match kitchens with
        customer demand and, only if you agree, to email you.
      </p>

      <h2>Where it is stored</h2>
      <p>
        On servers in Canada (Supabase, Canada Central region). Our website host (Cloudflare) may process
        request data outside Canada. Emails we send, such as sign-in links and replies to your messages, pass
        through our email provider (Resend), which may store them outside Canada. [TO CONFIRM WITH COUNSEL]
      </p>

      <h2>Kitchens not on Tiffin Picks yet</h2>
      <p>
        We show kitchens that haven&apos;t joined Tiffin Picks, from the list kept by Clever Puffin&apos;s
        Tiffin Finder. When you press &quot;Ask them to join Tiffin Picks&quot;, your browser sends Clever
        Puffin the kitchen and the town you were looking at. Clever Puffin counts each person once per
        kitchen, by a scrambled form of your internet address, and shows only how many people asked and from
        which towns, never who. If you are signed in, we also note on your account that you asked. [TO CONFIRM
        WITH COUNSEL]
      </p>

      <h2>Analytics</h2>
      <p>We use privacy-friendly analytics that do not use cookies or track you across sites.</p>

      <h2>Your choices</h2>
      <p>
        You can ask to see, correct or delete your information, or withdraw email consent, by writing to{" "}
        <a className="font-semibold text-brand underline" href={`mailto:${site.contactEmail}`}>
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
