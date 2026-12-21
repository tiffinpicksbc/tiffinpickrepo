import { z } from "zod";
import { CAMPUSES } from "@/lib/constants/campuses";
import {
  BUDGETS,
  CUISINES,
  DIETS,
  PERMIT_AUTHORITIES,
  PERMIT_STATUSES,
  valuesOf,
} from "@/lib/constants/options";
import {
  checkbox,
  email,
  optionalPhone,
  optionalText,
  requiredPhone,
  toPostalPrefix,
} from "@/lib/validation/fields";

const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.enum(values), z.literal("")])
    .optional()
    .transform((v) => (v ? v : undefined));

const cuisineList = z
  .array(z.enum(valuesOf(CUISINES)))
  .max(CUISINES.length)
  .default([]);

/** Dates as yyyy-mm-dd from <input type="date">, today up to one year ahead. */
const startDate = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return undefined;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) {
      ctx.addIssue({ code: "custom", message: "Please choose a valid date." });
      return z.NEVER;
    }
    const today = new Date().toISOString().slice(0, 10);
    const limit = new Date(Date.now() + 366 * 86_400_000).toISOString().slice(0, 10);
    if (v < today || v > limit) {
      ctx.addIssue({ code: "custom", message: "Please choose a date within the next year." });
      return z.NEVER;
    }
    return v;
  });

export const studentWaitlistSchema = z
  .object({
    email,
    firstName: optionalText(80),
    postalCode: z
      .string()
      .trim()
      .optional()
      .transform((v, ctx) => {
        if (!v) return undefined;
        const prefix = toPostalPrefix(v);
        if (!prefix) {
          ctx.addIssue({ code: "custom", message: "Please enter a valid postal code, like V3W." });
          return z.NEVER;
        }
        return prefix;
      }),
    campus: optionalEnum(valuesOf(CAMPUSES)),
    diet: z.enum(valuesOf(DIETS)).default("no_preference"),
    cuisines: cuisineList,
    budget: optionalEnum(valuesOf(BUDGETS)),
    startDate,
    phone: optionalPhone,
    consentEmail: checkbox,
  })
  .refine((d) => d.postalCode || d.campus, {
    message: "Please enter your postal code or choose your nearest campus.",
    path: ["postalCode"],
  });

export type StudentWaitlistInput = z.infer<typeof studentWaitlistSchema>;

export const vendorInterestSchema = z
  .object({
    businessName: z.string().trim().min(1, "Please enter your business name.").max(120),
    contactName: z.string().trim().min(1, "Please enter a contact name.").max(80),
    email,
    phone: requiredPhone,
    cuisines: cuisineList.refine((c) => c.length > 0, "Please choose at least one cuisine."),
    deliveryAreas: z
      .string()
      .trim()
      .min(1, "Please list at least one area you deliver to.")
      .max(600)
      .transform((v) =>
        Array.from(
          new Set(
            v
              .split(/[,;\n]+/)
              .map((a) => a.trim().replace(/\s+/g, " "))
              .filter(Boolean)
              .map((a) => (/^[a-z]\d[a-z]$/i.test(a) ? a.toUpperCase() : a)),
          ),
        ),
      )
      .pipe(
        z
          .array(z.string().max(40, "Each area should be under 40 characters."))
          .min(1, "Please list at least one area you deliver to.")
          .max(30, "Please list up to 30 areas."),
      ),
    permitStatus: z.enum(valuesOf(PERMIT_STATUSES), "Please tell us about your food permit."),
    permitAuthority: optionalEnum(valuesOf(PERMIT_AUTHORITIES)),
    alreadyDelivers: z.enum(["yes", "no"], "Please tell us if you deliver today."),
    dailyCapacity: z
      .string()
      .trim()
      .optional()
      .transform((v, ctx) => {
        if (!v) return undefined;
        const n = Number(v);
        if (!Number.isInteger(n) || n < 1 || n > 5000) {
          ctx.addIssue({ code: "custom", message: "Please enter a number between 1 and 5000." });
          return z.NEVER;
        }
        return n;
      }),
    consentEmail: checkbox,
  })
  .refine((d) => d.permitStatus === "no" || d.permitAuthority, {
    message: "Please choose the health authority.",
    path: ["permitAuthority"],
  });

export type VendorInterestInput = z.infer<typeof vendorInterestSchema>;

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
