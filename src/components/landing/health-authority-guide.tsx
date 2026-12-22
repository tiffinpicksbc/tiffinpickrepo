import {
  DOCUMENTS_WE_CHECK,
  HEALTH_AUTHORITIES,
  HEALTH_INFO_CHECKED_ON,
  PERMIT_STEPS,
  type HealthAuthorityId,
} from "@/lib/constants/health-authorities";

const checkedOn = new Date(`${HEALTH_INFO_CHECKED_ON}T12:00:00Z`).toLocaleDateString("en-CA", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

type PermitCity = { short: string; healthAuthority: HealthAuthorityId };

/** Permit guidance for kitchens, taken from the health authorities' own websites. */
export function HealthAuthorityGuide({ cities }: { cities: readonly PermitCity[] }) {
  const citiesFor = (id: HealthAuthorityId) =>
    cities.filter((c) => c.healthAuthority === id).map((c) => c.short);
  return (
    <section
      aria-labelledby="permits-heading"
      className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-16"
      id="permits"
    >
      <h2 id="permits-heading" className="text-3xl font-bold tracking-tight">
        Food permits: what you need before you go live
      </h2>
      <p className="mt-3 max-w-3xl text-muted">
        Your regional health authority issues the permit, not Tiffin Picks. This is a summary of what Fraser
        Health and Vancouver Coastal Health say on their websites. Always follow your health authority&apos;s
        own instructions, and ask them if you are unsure, especially if you cook at home.
      </p>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {(Object.keys(HEALTH_AUTHORITIES) as HealthAuthorityId[]).map((id) => {
          const a = HEALTH_AUTHORITIES[id];
          return (
            <div key={id} className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <h3 className="text-xl font-bold">{a.name}</h3>
              <p className="mt-1 text-sm text-muted">Covers {a.region}.</p>
              <p className="mt-3 text-sm">
                <span className="font-semibold">Our cities: </span>
                {citiesFor(id).join(", ")}
              </p>
              <a
                href={a.permitsUrl}
                rel="noopener"
                className="mt-4 inline-flex min-h-11 items-center font-semibold text-brand underline"
              >
                {a.name}: how to get a permit<span className="sr-only"> (opens their website)</span>
              </a>
            </div>
          );
        })}
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <h3 className="text-xl font-bold">What both health authorities ask for</h3>
          <ol className="mt-4 space-y-4">
            {PERMIT_STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-4">
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-soft font-bold text-brand"
                >
                  {i + 1}
                </span>
                <span>
                  <span className="block font-semibold">{s.title}</span>
                  <span className="mt-0.5 block text-muted">{s.body}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-6 rounded-2xl bg-turmeric-soft p-4 text-sm">
            <span className="font-semibold">Cooking at home?</span> Ask your health authority whether your
            home kitchen can be permitted before you apply. Some cooks rent time in a permitted commercial or
            shared kitchen instead.
          </p>
        </div>

        <div className="self-start rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <h3 className="text-xl font-bold">What we check before you go live</h3>
          <ul className="mt-4 space-y-3">
            {DOCUMENTS_WE_CHECK.map((d) => (
              <li key={d} className="flex gap-3">
                <svg viewBox="0 0 20 20" aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand">
                  <circle cx="10" cy="10" r="9" fill="currentColor" />
                  <path
                    d="M6 10.2l2.6 2.6L14 7.4"
                    fill="none"
                    stroke="#fff"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
                <span>{d}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted">
            Our team looks at your documents and the expiry dates. Only then does your listing show
            &ldquo;Permit checked&rdquo;. That means we have seen your permit; it is not a food safety
            inspection. You can register your interest now, even while your permit is in progress.
          </p>
        </div>
      </div>

      <p className="mt-8 text-xs text-muted">
        Summarised from the Fraser Health and Vancouver Coastal Health websites on {checkedOn}. Rules can
        change: your health authority&apos;s website is the official source.
      </p>
    </section>
  );
}
