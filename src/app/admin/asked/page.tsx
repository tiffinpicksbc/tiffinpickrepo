import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { askedText } from "@/lib/outside/asked";
import { OUTSIDE_SOURCE } from "@/lib/outside/kitchens";
import { sharedAsked } from "@/server/outside/asked";
import { requireAdmin } from "@/server/admin/auth";

export const metadata: Metadata = { title: "Asked-for kitchens" };

export default function AskedPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Asked />
    </Suspense>
  );
}

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    timeZone: "America/Vancouver",
  });

/**
 * Kitchens not on Tiffin Picks yet that customers asked to join or saved (founder, 2026-12-31): who to invite first.
 * Counts only, never which customers.
 */
async function Asked() {
  const { supabase } = await requireAdmin();
  const [{ data, error }, { data: lastRun }, waiting] = await Promise.all([
    supabase.rpc("outside_kitchen_demand"),
    supabase
      .from("job_runs")
      .select("finished_at, status")
      .eq("job", "outside-kitchens")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    sharedAsked(),
  ]);
  const rows = data ?? [];
  const people = (id: string) => waiting.get(id)?.people ?? 0;
  const wanted = rows
    .filter((r) => people(r.id) > 0 || r.saves > 0)
    .sort((a, b) => people(b.id) - people(a.id) || b.saves - a.saves);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Asked-for kitchens</h1>
        <p className="mt-1 max-w-3xl text-muted">
          Kitchens not on Tiffin Picks yet, from {OUTSIDE_SOURCE}, copied every day by the outside-kitchens
          job. Customers see the ones that deliver to their city on Kitchens, and can ask them to join or save
          them. Invite the most asked-for ones from{" "}
          <Link
            href="/admin/prospects"
            className="font-semibold text-brand underline-offset-4 hover:underline"
          >
            Prospects
          </Link>{" "}
          (Add from a link, with their website).
        </p>
        <p className="mt-2 text-sm text-muted">
          {rows.length} kitchens on the list.{" "}
          {lastRun?.finished_at
            ? `Last copied ${when(lastRun.finished_at)}${lastRun.status === "failed" ? " (failed)" : ""}.`
            : "Not copied yet: run the outside-kitchens job."}
        </p>
      </div>
      {error ? (
        <p role="alert">Couldn&apos;t load the list.</p>
      ) : wanted.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-6 text-muted">
          Nobody has asked for or saved a kitchen yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="py-2 pr-4 font-semibold">Kitchen</th>
                <th className="py-2 pr-4 font-semibold">People waiting</th>
                <th className="py-2 pr-4 font-semibold">Saved here</th>
                <th className="py-2 font-semibold">Contact</th>
              </tr>
            </thead>
            <tbody>
              {wanted.map((r) => (
                <tr key={r.id} className="border-b border-line align-top">
                  <td className="py-2 pr-4">
                    <span className="font-semibold">{r.name}</span>
                    {r.town && <span className="block text-muted">{r.town}</span>}
                    {r.removed && <span className="block text-muted">No longer on the list</span>}
                  </td>
                  <td className="py-2 pr-4">
                    {people(r.id)}
                    {people(r.id) > 0 && (
                      <span className="block text-muted">
                        {askedText(waiting.get(r.id), 0)?.split(": ")[1] ?? ""}
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-4">{r.saves}</td>
                  <td className="py-2">
                    {r.phone && <span className="block">{r.phone}</span>}
                    {r.website && (
                      <a
                        href={r.website}
                        rel="nofollow noopener noreferrer"
                        target="_blank"
                        className="text-brand underline-offset-4 hover:underline"
                      >
                        Website
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
