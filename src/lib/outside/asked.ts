import { z } from "zod";

// One "people waiting" count for Tiffin Picks and Clever Puffin's Tiffin Finder (founder, 2026-12-31: "That number
// should match what we have in Tiffin Finder"). Clever Puffin keeps it: we read it live and the visitor's own browser
// adds to it, so one person counts once per kitchen across both sites.

export const ASKED_URL = "https://cleverpuffin.ca/api/tiffin?asked";
/** Visitors see the number from this many people on, as on Tiffin Finder (founder, 2026-12-31: "Just show 1 or 2
 * people also"). */
export const ASKED_PUBLIC_FROM = 1;

export type Asked = { people: number; towns: Record<string, number> };

const askedList = z.object({
  kitchens: z.record(
    z.string(),
    z.object({
      people: z.number().int().nonnegative(),
      towns: z.record(z.string(), z.number().int().nonnegative()).optional(),
    }),
  ),
});

/** Clever Puffin's answer as a map by kitchen id; anything we don't understand is an empty map. */
export function readAsked(body: unknown): Map<string, Asked> {
  const parsed = askedList.safeParse(body);
  if (!parsed.success) return new Map();
  return new Map(
    Object.entries(parsed.data.kitchens).map(([id, a]) => [id, { people: a.people, towns: a.towns ?? {} }]),
  );
}

const shortTown = (t: string) => t.replace(/,\s*(BC|British Columbia)$/i, "").trim();

/** "7 people want to order from them here: 6 from Surrey, 1 from Abbotsford"; null below `from`. */
export function askedText(a: Asked | undefined, from = ASKED_PUBLIC_FROM): string | null {
  if (!a || a.people < Math.max(from, 1)) return null;
  const towns = Object.entries(a.towns)
    .filter(([, n]) => n > 0)
    .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));
  const named = towns.slice(0, 3).map(([t, n]) => `${n} from ${shortTown(t)}`);
  if (towns.length > 3) named.push(`${towns.slice(3).reduce((s, [, n]) => s + n, 0)} from other towns`);
  const head = `${a.people} ${a.people === 1 ? "person wants" : "people want"} to order from them on Tiffin Picks`;
  return named.length ? `${head}: ${named.join(", ")}` : head;
}

/** The town we send with a vote: where the visitor is looking, as "Surrey, BC". */
export const askTown = (place: string | null | undefined) => (place ? `${shortTown(place)}, BC` : undefined);
