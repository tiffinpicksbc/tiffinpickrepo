import { z } from "zod";

// Canadian forward sortation area (first 3 characters of a postal code).
// D, F, I, O, Q, U never appear; W and Z never start a code.
const FSA = /^[ABCEGHJ-NPRSTVXY][0-9][ABCEGHJ-NPRSTV-Z]$/;
const POSTAL = /^[ABCEGHJ-NPRSTVXY][0-9][ABCEGHJ-NPRSTV-Z] ?[0-9][ABCEGHJ-NPRSTV-Z][0-9]$/;

/**
 * Accepts a full postal code ("v6t 1z4") or just its first 3 characters
 * ("V6T") and returns only the first 3, upper-cased. Returns null when the
 * input is not a valid Canadian postal code or prefix.
 */
export function toPostalPrefix(input: string): string | null {
  const value = input.trim().toUpperCase().replace(/\s+/g, " ");
  if (FSA.test(value)) return value;
  if (POSTAL.test(value)) return value.slice(0, 3);
  return null;
}

/** Normalises a Canadian/US phone number to E.164 (+1XXXXXXXXXX), or null. */
export function toE164(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

/** Empty strings from form fields become undefined. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Please keep this under ${max} characters.`)
    .transform((v) => (v === "" ? undefined : v))
    .optional();

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email("Please enter a valid email address."));

export const requiredPhone = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const phone = toE164(v);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "Please enter a 10-digit phone number." });
      return z.NEVER;
    }
    return phone;
  });

export const optionalPhone = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return undefined;
    const phone = toE164(v);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "Please enter a 10-digit phone number." });
      return z.NEVER;
    }
    return phone;
  });

/** HTML checkboxes send "on" when ticked and nothing otherwise. */
export const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.boolean()])
  .optional()
  .transform((v) => v === "on" || v === "true" || v === true);
