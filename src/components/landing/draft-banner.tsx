export function DraftBanner() {
  return (
    <div role="note" className="rounded-xl border-2 border-danger bg-surface p-4">
      <p className="font-bold text-danger">DRAFT: not final legal text</p>
      <p className="mt-1 text-sm">
        This page is a placeholder outline. It must be reviewed and completed by a lawyer qualified in British
        Columbia before Tiffin Picks launches. It is not legal advice and does not yet describe binding terms.
      </p>
    </div>
  );
}

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl space-y-6 px-4 py-10 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_p]:text-muted">
      <h1 className="text-4xl font-bold tracking-tight">{title}</h1>
      <DraftBanner />
      {children}
    </article>
  );
}
