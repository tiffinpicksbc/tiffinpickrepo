import Link from "next/link";

/** Heading and back link for the kitchen portal's inner pages. */
export function KitchenSubpage({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/kitchen"
          className="text-sm font-semibold text-brand underline-offset-4 hover:underline print:hidden"
        >
          ← Back to your kitchen
        </Link>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">{title}</h1>
        <p className="mt-1 text-muted">{intro}</p>
      </div>
      {children}
    </div>
  );
}

export function Panel({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <h2 id={id} className="mb-4 text-xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}
