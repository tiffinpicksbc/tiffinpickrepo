import { z } from "zod";
import { CAMPUSES } from "@/lib/constants/campuses";
import { cityValue } from "@/lib/constants/cities";
import { PERMIT_STATUSES, PICKABLE_DIETS, valuesOf } from "@/lib/constants/options";
import { checkbox, email, optionalText, requiredPhone } from "@/lib/validation/fields";
import { cleanTown } from "@/lib/geo/towns";

const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.enum(values), z.literal("")])
    .optional()
    .transform((v) => (v ? v : undefined));

const CHOOSE_CITY = "Please choose your city.";

/** Customer waitlist: as short as possible. Only email and a city (or a town) are required. */
export const customerWaitlistSchema = z
  .object({
    email,
    // A city from the list, "other" (Somewhere else), or empty when the town says it (resolveWhere decides).
    city: z
      .string()
      .trim()
      .optional()
      .transform((v) => v || undefined)
      .refine((v) => !v || /^[a-z][a-z0-9_]{1,39}$/.test(v), CHOOSE_CITY),
    // The town or neighbourhood they typed (founder, 2026-12-29: city search).
    town: z
      .string()
      .max(200)
      .optional()
      .transform((v) => cleanTown(v ?? "") || undefined),
    campus: optionalEnum(valuesOf(CAMPUSES)),
    // Tick any that apply; none means no preference.
    diets: z
      .array(z.enum(valuesOf(PICKABLE_DIETS)))
      .max(PICKABLE_DIETS.length)
      .default([])
      .transform((d) => Array.from(new Set(d))),
    consentEmail: checkbox,
    // A friend's invite code (founder, 2026-12-24), typed in; optional. Spaces and dashes are ignored.
    inviteCode: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s-]/g, "").toUpperCase())
      .refine(
        (v) => v === "" || /^[A-HJ-NP-Z2-9]{8}$/.test(v),
        "Check the code: it has 8 letters and numbers.",
      )
      .transform((v) => v || undefined)
      .optional(),
  })
  .refine((d) => d.city || d.town, { message: CHOOSE_CITY, path: ["city"] });

export type CustomerWaitlistInput = z.infer<typeof customerWaitlistSchema>;

/** Kitchen interest: enough to call the kitchen back and to match it with demand. */
export const kitchenInterestSchema = z.object({
  contactName: z.string().trim().min(1, "Please enter your name.").max(80),
  businessName: optionalText(120),
  email,
  phone: requiredPhone,
  city: cityValue("Please choose where your kitchen is."),
  deliveryAreas: z
    .array(cityValue())
    .max(200)
    .default([])
    .transform((d) => Array.from(new Set(d))),
  permitStatus: z.enum(valuesOf(PERMIT_STATUSES), "Please tell us about your food permit."),
  consentEmail: checkbox,
});

export type KitchenInterestInput = z.infer<typeof kitchenInterestSchema>;

/** The kitchen's own city first, then the other cities it delivers to, without repeats. */
export const deliveryCities = (d: Pick<KitchenInterestInput, "city" | "deliveryAreas">) =>
  Array.from(new Set([d.city, ...d.deliveryAreas]));

/** Converts FormData into a plain object, collecting repeated keys into arrays. */
export function formDataToObject(form: FormData, arrayKeys: readonly string[] = []) {
  const out: Record<string, unknown> = {};
  for (const key of new Set(form.keys())) {
    const all = form.getAll(key).filter((v): v is string => typeof v === "string");
    out[key] = arrayKeys.includes(key) ? all : all[0];
  }
  for (const key of arrayKeys) out[key] ??= [];
  return out;
}

/** Flattens Zod issues into { field: firstMessage } for the form UI. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}
