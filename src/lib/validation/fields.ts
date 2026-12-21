import { z } from "zod";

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

/** HTML checkboxes send "on" when ticked and nothing otherwise. */
export const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.boolean()])
  .optional()
  .transform((v) => v === "on" || v === "true" || v === true);
