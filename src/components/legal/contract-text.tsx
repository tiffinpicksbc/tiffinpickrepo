import { CONTRACT_DRAFT_NOTICE, contractSections } from "@/lib/legal/kitchen-contract";

/** A contract's text as headed sections, under the DRAFT notice (always shown, signed or not). */
export function ContractText({ title, body }: { title: string; body: string }) {
  return (
    <article className="space-y-5 rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <p role="note" className="rounded-xl border border-turmeric bg-turmeric-soft p-4 text-sm font-semibold">
        {CONTRACT_DRAFT_NOTICE}
      </p>
      <h2 className="text-2xl font-bold">{title}</h2>
      {contractSections(body).map((s, i) => (
        <section key={i} className="space-y-2">
          {s.heading && <h3 className="text-lg font-bold">{s.heading}</h3>}
          {s.lines.map((l, j) => (
            <p key={j}>{l}</p>
          ))}
          {s.points.length > 0 && (
            <ul className="list-disc space-y-1.5 pl-5">
              {s.points.map((p, j) => (
                <li key={j}>{p}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </article>
  );
}
