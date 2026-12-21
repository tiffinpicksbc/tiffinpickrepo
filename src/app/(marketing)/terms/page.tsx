import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/draft-banner";

export const metadata: Metadata = {
  title: "Terms (draft)",
  description: "Terms of use for Tiffin Picks. Draft pending legal review.",
  alternates: { canonical: "/terms" },
};

// TODO(legal): a BC lawyer must write the customer terms and the vendor agreement.
export default function TermsPage() {
  return (
    <LegalPage title="Terms of use">
      <p>Outline of the topics the final terms will cover.</p>

      <h2>What Tiffin Picks is</h2>
      <p>
        Tiffin Picks is a marketplace that connects customers with independent kitchens. Tiffin Picks does not
        prepare or deliver food. Each kitchen is responsible for its food and its deliveries.
      </p>

      <h2>The waitlist</h2>
      <p>Joining the waitlist is free and does not create an order or any obligation to buy.</p>

      <h2>Still to be written by counsel</h2>
      <ul>
        <li>Ordering, payment, cancellation, pause and refund rules.</li>
        <li>
          Responsibilities of kitchens and of Tiffin Picks, including what &quot;permit checked&quot; means.
        </li>
        <li>Reviews, acceptable use, liability, governing law (British Columbia) and dispute resolution.</li>
      </ul>
    </LegalPage>
  );
}
