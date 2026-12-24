import { MEAL_STYLES, type MealStyle } from "@/lib/constants/meal-styles";
import { z } from "zod";
import { ALLERGENS } from "@/lib/constants/allergens";
import { cityValue } from "@/lib/constants/cities";
import { PICKABLE_DIETS } from "@/lib/constants/options";

// Menus, plans and delivery settings in the kitchen portal (milestone 2). The database checks mirror these.

export const PLAN_KINDS = [
  { value: "trial", label: "Trial" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
] as const;
export type PlanKind = (typeof PLAN_KINDS)[number]["value"];

export const ISO_WEEKDAYS = [
  { value: 1, label: "Monday", short: "Mon" },
  { value: 2, label: "Tuesday", short: "Tue" },
  { value: 3, label: "Wednesday", short: "Wed" },
  { value: 4, label: "Thursday", short: "Thu" },
  { value: 5, label: "Friday", short: "Fri" },
  { value: 6, label: "Saturday", short: "Sat" },
  { value: 7, label: "Sunday", short: "Sun" },
] as const;

/** "12", "12.5", "$12.50" → 1250. Null for anything else. */
export function dollarsToCents(input: string): number | null {
  const text = input.trim().replace(/^\$/, "").trim();
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(text)) return null;
  return Math.round(Number(text) * 100);
}

/** 1250 → "$12.50", 1200 → "$12". */
export function formatCents(cents: number): string {
  const dollars = cents / 100;
  return `$${Number.isInteger(dollars) ? dollars : dollars.toFixed(2)}`;
}

/** 1250 → "12.50" for a form field (no dollar sign). */
export const centsToField = (cents: number) =>
  cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);

const money = (min: number, max: number, message: string) =>
  z.string().transform((v, ctx) => {
    const cents = dollarsToCents(v);
    if (cents === null || cents < min || cents > max) {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    return cents;
  });

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => v || null);

const allergenValues = ALLERGENS.map((a) => a.value) as [string, ...string[]];
const dietValues = PICKABLE_DIETS.map((d) => d.value) as [string, ...string[]];

export const dishSchema = z
  .object({
    id: z.union([z.literal("").transform(() => null), z.uuid()]),
    name: z.string().trim().min(1, "Give the dish a name.").max(80, "Keep the name under 80 characters."),
    description: optionalText(300, "Keep the description under 300 characters."),
    diets: z.array(z.enum(dietValues)).min(1, "Pick at least one diet."),
    contains: z.array(z.enum(allergenValues)),
    mayContain: z.array(z.enum(allergenValues)),
  })
  .refine((d) => !d.contains.some((a) => d.mayContain.includes(a)), {
    path: ["mayContain"],
    message: "An allergen is either in the dish or a cross-contact risk, not both.",
  });

export const planSchema = z.object({
  id: z.union([z.literal("").transform(() => null), z.uuid()]),
  kind: z.enum(["trial", "weekly", "monthly"], { message: "Pick a plan type." }),
  name: z.string().trim().min(1, "Give the plan a name.").max(60, "Keep the name under 60 characters."),
  whatIsInAMeal: z
    .string()
    .trim()
    .min(1, "Say what is in each meal.")
    .max(300, "Keep this under 300 characters."),
  meals: z
    .string()
    .trim()
    .regex(/^\d{1,2}$/, "Enter the number of meals, from 1 to 62.")
    .transform(Number)
    .refine((n) => n >= 1 && n <= 62, "Enter the number of meals, from 1 to 62."),
  price: money(100, 500000, "Enter a price from $1 to $5000, like 120 or 89.99."),
  // Meal styles (founder, 2026-12-24) and the kitchen's own protein estimate per meal, both optional.
  styles: z
    .array(z.enum(MEAL_STYLES.map((s) => s.value) as [MealStyle, ...MealStyle[]]))
    .max(MEAL_STYLES.length)
    .default([])
    .transform((s) => Array.from(new Set(s))),
  proteinGrams: z
    .string()
    .trim()
    .default("")
    .refine((v) => v === "" || (/^\d{1,3}$/.test(v) && Number(v) >= 1 && Number(v) <= 300), {
      message: "Enter grams from 1 to 300, or leave it empty.",
    })
    .transform((v) => (v === "" ? null : Number(v))),
});

/** A plan template (admin, /admin/plan-templates): a plan without a price, which each kitchen sets. */
export const planTemplateSchema = planSchema.omit({ price: true }).extend({
  note: z.string().trim().max(80, "Keep the note under 80 characters.").default(""),
  sortOrder: z
    .string()
    .trim()
    .regex(/^\d{0,3}$/, "Enter a number from 0 to 999.")
    .default("")
    .transform((v) => (v === "" ? 0 : Number(v))),
});

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time.");
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export const deliveryDaySchema = z
  .object({ weekday: z.number().int().min(1).max(7), start: time, end: time })
  .refine((d) => minutes(d.end) - minutes(d.start) >= 30, {
    path: ["end"],
    message: "The window must end at least 30 minutes after it starts.",
  });

/**
 * The delivery form: cities, fee, minimum order, daily capacity, and a start and end time for each weekday the
 * kitchen delivers (a ticked day sends day-N=on with start-N and end-N).
 */
export function parseDeliverySettings(form: Record<string, unknown>) {
  const errors: Record<string, string> = {};
  const base = z
    .object({
      cities: z.array(cityValue()).min(1, "Pick at least one city.").max(200),
      fee: money(0, 10000, "Enter a fee from $0 to $100."),
      minimum: money(0, 100000, "Enter a minimum from $0 to $1000."),
      capacity: z.union([
        z.literal("").transform(() => null),
        z
          .string()
          .trim()
          .regex(/^\d{1,4}$/, "Enter a number from 1 to 1000, or leave it blank.")
          .transform(Number)
          .refine((n) => n >= 1 && n <= 1000, "Enter a number from 1 to 1000, or leave it blank."),
      ]),
    })
    .safeParse(form);
  if (!base.success) {
    for (const issue of base.error.issues) errors[String(issue.path[0])] ??= issue.message;
  }
  const days: z.infer<typeof deliveryDaySchema>[] = [];
  for (const { value } of ISO_WEEKDAYS) {
    if (form[`day-${value}`] !== "on") continue;
    const day = deliveryDaySchema.safeParse({
      weekday: value,
      start: form[`start-${value}`],
      end: form[`end-${value}`],
    });
    if (day.success) days.push(day.data);
    else errors[`end-${value}`] = day.error.issues[0]?.message ?? "Check the times.";
  }
  if (days.length === 0 && !Object.keys(errors).some((k) => k.startsWith("end-"))) {
    errors.days = "Pick at least one delivery day.";
  }
  if (!base.success || Object.keys(errors).length > 0) return { success: false as const, errors };
  return { success: true as const, data: { ...base.data, days } };
}

export const closedDateSchema = z.object({
  date: z.iso.date("Pick a date."),
  reason: optionalText(120, "Keep the reason under 120 characters."),
});

/** The seven dates (Monday first) of the week containing `isoDate`. */
export function weekOf(isoDate: string): string[] {
  const d = new Date(`${isoDate}T12:00:00Z`);
  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday);
    day.setUTCDate(monday.getUTCDate() + i);
    return day.toISOString().slice(0, 10);
  });
}

/** ISO weekday (1 = Monday) of a date string. */
export const isoWeekday = (isoDate: string) => ((new Date(`${isoDate}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;

export const dayMenuSchema = z.object({
  date: z.iso.date(),
  dishes: z.array(z.uuid()).max(20, "Pick at most 20 dishes for a day."),
});
