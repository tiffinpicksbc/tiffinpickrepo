import { z } from "zod";
import { ALLERGENS } from "@/lib/constants/allergens";
import { CAMPUSES } from "@/lib/constants/campuses";
import { MEAL_STYLES } from "@/lib/constants/meal-styles";
import { PICKABLE_DIETS } from "@/lib/constants/options";
import { MAX_PER_MEAL_CHOICES } from "@/lib/marketplace/listing";

/**
 * "What should I eat?" (founder, 2026-12-24): a visitor writes what they want and it becomes our own browse filters.
 * Tiffy only ever picks from these lists; the results are our listings, so nothing is made up. Without Tiffy the
 * same words are matched here (`wordsFinder`), so the box always works.
 */

export type FinderCity = { value: string; label: string };

export type FinderChoice = {
  city?: string;
  diets: string[];
  avoid: string[];
  styles: string[];
  /** One of `MAX_PER_MEAL_CHOICES`, in cents. */
  max?: string;
  /** ISO weekday, 1 = Monday. */
  day?: number;
  trial: boolean;
};

/** The longest question we take. */
export const MAX_FINDER_CHARS = 200;

/** A campus named on its own ("near SFU") means the city of its main campus. */
const CAMPUS_WORDS: [RegExp, string][] = [
  [/\bubc\b/, "ubc_uel"],
  [/\b(sfu|bcit)\b/, "burnaby"],
  [/\b(kpu|kwantlen)\b/, "surrey"],
  [/\b(langara|vcc|ucw)\b/, "vancouver"],
  [/\bcapilano\b/, "north_vancouver_district"],
  [/\bdouglas college\b/, "new_westminster"],
  [/\bufv\b/, "abbotsford"],
];

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/** The tightest price choice the visitor's budget allows ("under $14" shows up to $12). */
export function maxChoice(dollars: number | undefined): string | undefined {
  if (!dollars || !Number.isFinite(dollars) || dollars <= 0) return undefined;
  const fits = MAX_PER_MEAL_CHOICES.filter((m) => Number(m.value) <= dollars * 100);
  return (fits.at(-1) ?? MAX_PER_MEAL_CHOICES[0]).value;
}

export function finderPrompt(cities: readonly FinderCity[]): string {
  return `You help people in Metro Vancouver and the Fraser Valley find tiffin (home-style meal) plans. Turn their words into search filters.
Return only JSON, no other words: {"city":string|null,"diets":[string],"avoid":[string],"styles":[string],"max_dollars_per_meal":number|null,"weekday":string|null,"trial":boolean}
- city: one of ${cities.map((c) => `"${c.value}" (${c.label})`).join(", ")}; null if none named. Pick the city a campus or neighbourhood is in.
- diets: any of ${PICKABLE_DIETS.map((d) => `"${d.value}" (${d.label})`).join(", ")}. "No onion or garlic" means "jain". Only what they ask for.
- avoid: allergens they can't eat, any of ${ALLERGENS.map((a) => `"${a.value}"`).join(", ")}. "Dairy" or "lactose" is "milk", "gluten" is "wheat", "nuts" is both "peanuts" and "tree_nuts".
- styles: any of ${MEAL_STYLES.map((s) => `"${s.value}" (${s.label})`).join(", ")}. Gym, muscle or protein means "high_protein"; healthy or light means "balanced"; dal, roti, desi or ghar ka khana means "indian".
- max_dollars_per_meal: only a dollar amount they actually write ("under $15" is 15); words like cheap or budget are not an amount, so null. weekday: a day of the week they name, lower case, else null. trial: true if they want to try one meal or a trial first.
Use only these values. If unsure, leave it out.`;
}

/** A list, or one value on its own (the model sometimes drops the brackets). */
const list = z.preprocess((v) => (typeof v === "string" ? [v] : v), z.array(z.string()).nullish());

const answer = z.object({
  city: z.string().nullish(),
  diets: list,
  avoid: list,
  styles: list,
  max_dollars_per_meal: z.number().nullish(),
  weekday: z.string().nullish(),
  trial: z.boolean().nullish(),
});

const only = (values: readonly string[] | null | undefined, allowed: readonly { value: string }[]) => [
  ...new Set((values ?? []).filter((v) => allowed.some((a) => a.value === v))),
];

/** Tiffy's answer, kept to our own values. Null if it isn't an answer at all. */
export function parseFinder(json: unknown, cities: readonly FinderCity[]): FinderChoice | null {
  const parsed = answer.safeParse(json);
  if (!parsed.success) return null;
  const a = parsed.data;
  const day = a.weekday ? DAYS.indexOf(a.weekday.toLowerCase()) + 1 : 0;
  return {
    city: cities.some((c) => c.value === a.city) ? (a.city ?? undefined) : undefined,
    diets: only(a.diets, PICKABLE_DIETS),
    avoid: only(a.avoid, ALLERGENS),
    styles: only(a.styles, MEAL_STYLES),
    max: maxChoice(a.max_dollars_per_meal ?? undefined),
    day: day > 0 ? day : undefined,
    trial: a.trial === true,
  };
}

const WORDS: { re: RegExp; set: (c: FinderChoice) => void }[] = [
  {
    re: /\b(non[- ]?veg|chicken|mutton|lamb|goat|meat|fish|egg curry)\b/,
    set: (c) => void c.diets.push("non_veg"),
  },
  { re: /\b(?<!non[- ]?)(veg|vegetarian|veggie|shakahari)\b/, set: (c) => void c.diets.push("veg") },
  { re: /\b(jain|no onion|without onion|no garlic)\b/, set: (c) => void c.diets.push("jain") },
  { re: /\bhalal\b/, set: (c) => void c.diets.push("halal") },
  { re: /\b(protein|gym|muscle|bulk)/, set: (c) => void c.styles.push("high_protein") },
  { re: /\b(healthy|balanced|light|diet)\b/, set: (c) => void c.styles.push("balanced") },
  {
    re: /\b(indian|desi|dal|roti|ghar|homestyle|home[- ]style|punjabi|gujarati)\b/,
    set: (c) => void c.styles.push("indian"),
  },
  { re: /\b(trial|try (one|a|it)|one meal|single meal|just one)\b/, set: (c) => void (c.trial = true) },
  { re: /\b(peanut)/, set: (c) => void c.avoid.push("peanuts") },
  { re: /\b(tree nut|cashew|kaju|almond|badam|pistachio)/, set: (c) => void c.avoid.push("tree_nuts") },
  { re: /\bnut(s| allergy)?\b/, set: (c) => void c.avoid.push("peanuts", "tree_nuts") },
  { re: /\b(dairy|lactose|no milk|milk allergy|no paneer|vegan)\b/, set: (c) => void c.avoid.push("milk") },
  { re: /\b(gluten|wheat|celiac|coeliac)\b/, set: (c) => void c.avoid.push("wheat") },
  { re: /\b(no egg|egg allergy|eggless)\b/, set: (c) => void c.avoid.push("egg") },
  { re: /\b(sesame|til)\b/, set: (c) => void c.avoid.push("sesame") },
  { re: /\b(soy|soya)\b/, set: (c) => void c.avoid.push("soy") },
  { re: /\b(shellfish|shrimp|prawn)\b/, set: (c) => void c.avoid.push("shellfish") },
];

/** The same filters from plain word matching, for when Tiffy is off or busy. */
export function wordsFinder(text: string, cities: readonly FinderCity[]): FinderChoice {
  const t = ` ${text.toLowerCase()} `;
  const c: FinderChoice = { diets: [], avoid: [], styles: [], trial: false };
  for (const w of WORDS) if (w.re.test(t)) w.set(c);
  // "No dairy" is about allergens, "vegan" also means vegetarian.
  if (/\bvegan\b/.test(t)) c.diets.push("veg");
  const veg = c.diets.includes("veg") || c.diets.includes("jain");
  if (veg) c.diets = c.diets.filter((d) => d !== "non_veg");
  const named = [...cities]
    .sort((a, b) => b.label.length - a.label.length)
    .find((x) => t.includes(x.label.toLowerCase()) || t.includes(x.value.replace(/_/g, " ")));
  const campus =
    CAMPUSES.find((x) => x.city && t.includes(x.label.toLowerCase()))?.city ??
    CAMPUS_WORDS.find(([re]) => re.test(t))?.[1];
  const city = named ?? cities.find((x) => x.value === campus);
  const price = t.match(/\$\s?(\d{1,3}(?:\.\d{1,2})?)|(\d{1,3})\s?(?:dollars|bucks)/);
  const day = DAYS.findIndex((d) => t.includes(d)) + 1;
  return {
    city: city?.value,
    diets: [...new Set(c.diets)],
    avoid: [...new Set(c.avoid)],
    styles: [...new Set(c.styles)],
    max: maxChoice(price ? Number(price[1] ?? price[2]) : undefined),
    day: day > 0 ? day : undefined,
    trial: c.trial,
  };
}

/** Whether a choice says anything at all. */
export const finderFoundSomething = (c: FinderChoice) =>
  Boolean(c.city || c.diets.length || c.avoid.length || c.styles.length || c.max || c.day || c.trial);

/** The browse page with these filters. `asked` shows "Tiffy set these filters" there. */
export function finderHref(c: FinderChoice, by: "tiffy" | "words"): string {
  const q = new URLSearchParams();
  if (c.city) q.set("city", c.city);
  for (const s of c.styles) q.append("style", s);
  for (const d of c.diets) q.append("diet", d);
  for (const a of c.avoid) q.append("avoid", a);
  if (c.max) q.set("max", c.max);
  if (c.day) q.set("day", String(c.day));
  if (c.trial) q.set("trial", "1");
  q.set("asked", by);
  return `/kitchens?${q.toString()}`;
}
