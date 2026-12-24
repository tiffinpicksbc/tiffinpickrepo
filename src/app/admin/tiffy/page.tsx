import type { Metadata } from "next";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { FREE_NEURONS_A_DAY, TIFFY, TIFFY_FEATURES } from "@/lib/tiffy/answer";
import { setTiffySettings } from "@/server/actions/admin-tiffy";
import { requireAdmin } from "@/server/admin/auth";

export const metadata: Metadata = { title: TIFFY };

export default function TiffyPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Tiffy />
    </Suspense>
  );
}

/** Today and six days ago, as UTC dates (Workers AI's day). */
function usageDays() {
  const now = Date.now();
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return { today: day(now), weekAgo: day(now - 6 * 86_400_000) };
}

const fmt = (n: number) => Math.round(n).toLocaleString("en-CA");

async function Tiffy() {
  const { supabase } = await requireAdmin();
  const { today, weekAgo } = usageDays();
  const [{ data: settings }, { data: usage }] = await Promise.all([
    supabase.from("platform_settings").select("tiffy_on, tiffy_daily_neurons").limit(1).maybeSingle(),
    supabase.from("tiffy_usage").select("day, feature, calls, neurons").gte("day", weekAgo).order("day"),
  ]);
  const on = settings?.tiffy_on ?? false;
  const limit = settings?.tiffy_daily_neurons ?? 0;
  const rows = usage ?? [];
  const todayRows = rows.filter((r) => r.day === today);
  const usedToday = todayRows.reduce((sum, r) => sum + Number(r.neurons), 0);
  const days = [...new Set(rows.map((r) => r.day))].sort().reverse();

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{TIFFY}</h1>
        <p className="mt-1 max-w-2xl text-muted">
          {TIFFY} is our AI helper. It runs on Cloudflare Workers AI, which is free for the first{" "}
          {fmt(FREE_NEURONS_A_DAY)} units (&ldquo;neurons&rdquo;) a day. {TIFFY} counts its own use and stops
          at the limit below, so it never costs money. The day restarts at 4 pm Vancouver time (midnight UTC).
        </p>
      </div>

      <section
        aria-labelledby="today-heading"
        className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <h2 id="today-heading" className="text-xl font-bold">
          Today
        </h2>
        <p className="mt-2 text-lg">
          <strong>{fmt(usedToday)}</strong> of {fmt(limit)} used
          {on ? "" : `. ${TIFFY} is switched off.`}
        </p>
        <div
          className="mt-3 h-3 overflow-hidden rounded-full bg-line"
          role="img"
          aria-label={`${fmt(usedToday)} of ${fmt(limit)} used`}
        >
          <div
            className="h-full bg-brand"
            style={{ width: `${limit ? Math.min(100, (usedToday / limit) * 100) : 0}%` }}
          />
        </div>
        {todayRows.length > 0 ? (
          <ul className="mt-4 space-y-1 text-sm">
            {todayRows.map((r) => (
              <li key={r.feature}>
                {TIFFY_FEATURES[r.feature] ?? r.feature}: {r.calls} {r.calls === 1 ? "time" : "times"},{" "}
                {fmt(Number(r.neurons))}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-muted">Not used yet today.</p>
        )}
      </section>

      <section
        aria-labelledby="settings-heading"
        className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <h2 id="settings-heading" className="text-xl font-bold">
          Settings
        </h2>
        <form action={setTiffySettings} className="mt-4 space-y-4">
          <fieldset>
            <legend className="font-semibold">{TIFFY} is</legend>
            <div className="mt-2 flex gap-6">
              <label className="flex items-center gap-2">
                <input type="radio" name="on" value="1" defaultChecked={on} className="size-5 accent-brand" />{" "}
                On
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="on"
                  value="0"
                  defaultChecked={!on}
                  className="size-5 accent-brand"
                />{" "}
                Off
              </label>
            </div>
          </fieldset>
          <div>
            <label htmlFor="tiffy-limit" className="font-semibold">
              Daily limit
            </label>
            <p id="tiffy-limit-hint" className="text-sm text-muted">
              At most 9,500, to stay inside the free {fmt(FREE_NEURONS_A_DAY)}. Reading one menu photo uses
              about 50 to 200.
            </p>
            <input
              id="tiffy-limit"
              name="limit"
              type="number"
              min={0}
              max={9500}
              step={100}
              defaultValue={limit}
              aria-describedby="tiffy-limit-hint"
              className="mt-2 w-40 rounded-lg border border-line px-3 py-2"
            />
          </div>
          <Button type="submit">Save</Button>
        </form>
      </section>

      {days.length > 0 && (
        <section aria-labelledby="week-heading">
          <h2 id="week-heading" className="text-xl font-bold">
            Last 7 days
          </h2>
          <table className="mt-3 w-full max-w-lg text-left text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className="py-2 font-semibold">Day (UTC)</th>
                <th className="py-2 font-semibold">Times used</th>
                <th className="py-2 font-semibold">Used</th>
              </tr>
            </thead>
            <tbody>
              {days.map((day) => {
                const dayRows = rows.filter((r) => r.day === day);
                return (
                  <tr key={day} className="border-b border-line">
                    <td className="py-2">{day}</td>
                    <td className="py-2">{dayRows.reduce((s, r) => s + r.calls, 0)}</td>
                    <td className="py-2">{fmt(dayRows.reduce((s, r) => s + Number(r.neurons), 0))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
