import { contractSections } from "@/lib/legal/kitchen-contract";
import { RULE_BOOK_DRAFT_NOTICE } from "@/lib/legal/kitchen-rule-book";

const isHeading = (line: string) => /^\d+\.\s/.test(line);

/** The kitchen rule book's text (numbers already filled in), under its DRAFT notice. Printable on its own. */
export function RuleBookText({ text }: { text: string }) {
  const [title, ...rest] = contractSections(text);
  return (
    <article data-print className="space-y-5 rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <p role="note" className="rounded-xl border border-turmeric bg-turmeric-soft p-4 text-sm font-semibold">
        {RULE_BOOK_DRAFT_NOTICE}
      </p>
      {title && <h2 className="text-2xl font-bold">{title.heading ?? title.lines.join(" ")}</h2>}
      {rest.map((s, i) => (
        <section key={i} className="space-y-2">
          {s.heading && <h3 className="text-lg font-bold">{s.heading}</h3>}
          {s.lines.map((l, j) =>
            isHeading(l) ? (
              <h3 key={j} className="pt-2 text-lg font-bold">
                {l}
              </h3>
            ) : (
              <p key={j}>{l}</p>
            ),
          )}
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
