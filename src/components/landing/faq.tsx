export type FaqItem = { q: string; a: string };

export const FAQ: FaqItem[] = [
  {
    q: "What is a tiffin service?",
    a: "A tiffin service is a local kitchen that cooks home-style meals and delivers them on a regular plan, such as daily lunches or dinners for a week or a month.",
  },
  {
    q: "Is Tiffin Picks only for students?",
    a: "No. We started with students because many miss home-style food, but anyone can sign up and order: professionals, families and anyone who wants a regular home-cooked meal.",
  },
  {
    q: "Does Tiffin Picks cook or deliver the food?",
    a: "No. Tiffin Picks is a marketplace. Each kitchen cooks and delivers its own meals. We help you compare kitchens and order in one place.",
  },
  {
    q: "How do you choose which kitchens to list?",
    a: 'We only list kitchens after our team has checked their food permit documents. Look for the "permit checked" label on each kitchen.',
  },
  {
    q: "Which areas will you cover?",
    a: "Every city in Metro Vancouver, from Vancouver, Surrey, Burnaby and Richmond to the Tri-Cities, the North Shore, Delta, Langley, Maple Ridge and White Rock, plus the Fraser Valley: Abbotsford, Chilliwack, Mission and beyond. Your sign-up tells us where to start first.",
  },
  {
    q: "Do I have to pay to sign up?",
    a: "No. Signing up is free and does not commit you to anything. You pay only when you order a plan.",
  },
  {
    q: "Will you share my details?",
    a: "No. We do not sell your data. We store it in Canada and only email you if you tick the consent box. You can ask us to delete it at any time.",
  },
];

export function Faq({ items }: { items: FaqItem[] }) {
  return (
    <div className="divide-y divide-line rounded-2xl border border-line bg-surface">
      {items.map((item) => (
        <details key={item.q} className="group p-5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
            {item.q}
            <span aria-hidden="true" className="text-xl transition-transform group-open:rotate-45">
              +
            </span>
          </summary>
          <p className="mt-3 text-muted">{item.a}</p>
        </details>
      ))}
    </div>
  );
}

export function faqJsonLd(items: FaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((i) => ({
      "@type": "Question",
      name: i.q,
      acceptedAnswer: { "@type": "Answer", text: i.a },
    })),
  };
}
