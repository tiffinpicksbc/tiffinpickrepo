import { z } from "zod";
import { CITIES } from "@/lib/constants/cities";
import { valuesOf } from "@/lib/constants/options";
import { optionalText, requiredPhone } from "./fields";

export const kitchenDetailsSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, "Please enter your kitchen's name.")
    .max(80, "Please keep the name under 80 characters."),
  city: z.enum(valuesOf(CITIES), "Please choose where your kitchen is."),
  phone: requiredPhone,
  about: optionalText(1000),
});

export const DOCUMENT_KINDS = [
  { value: "health_permit", label: "Health operating permit" },
  { value: "foodsafe", label: "FOODSAFE Level 1 certificate" },
  { value: "other", label: "Other document" },
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number]["value"];
export const documentKindLabel = (kind: string) =>
  DOCUMENT_KINDS.find((k) => k.value === kind)?.label ?? kind;

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Please enter a date.");

/** Today in Vancouver as YYYY-MM-DD (permits expire by local date). */
export const todayInVancouver = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Vancouver" }).format(now);

export const documentSchema = z
  .object({
    kind: z.enum(["health_permit", "foodsafe", "other"], "Please choose what this document is."),
    expiresOn: z.union([z.literal("").transform(() => null), isoDate]),
  })
  .superRefine((d, ctx) => {
    if (d.kind === "health_permit" && !d.expiresOn) {
      ctx.addIssue({
        code: "custom",
        path: ["expiresOn"],
        message: "Please enter the date your permit expires.",
      });
    }
    if (d.expiresOn && d.expiresOn < todayInVancouver()) {
      ctx.addIssue({
        code: "custom",
        path: ["expiresOn"],
        message: "This date has passed. Upload a current document.",
      });
    }
  });

/** The file's real type from its first bytes, so a renamed file cannot pass as a PDF or photo. */
export function detectDocumentType(bytes: Uint8Array): { ext: string; mime: string } | null {
  const at = (offset: number, sig: number[]) => sig.every((b, i) => bytes[offset + i] === b);
  const text = (offset: number, s: string) =>
    at(
      offset,
      [...s].map((c) => c.charCodeAt(0)),
    );
  if (text(0, "%PDF-")) return { ext: "pdf", mime: "application/pdf" };
  if (at(0, [0xff, 0xd8, 0xff])) return { ext: "jpg", mime: "image/jpeg" };
  if (at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { ext: "png", mime: "image/png" };
  if (text(0, "RIFF") && text(8, "WEBP")) return { ext: "webp", mime: "image/webp" };
  if (text(4, "ftyp") && ["heic", "heix", "mif1", "msf1"].some((brand) => text(8, brand))) {
    return { ext: "heic", mime: "image/heic" };
  }
  return null;
}

export const documentReviewSchema = z
  .object({
    documentId: z.uuid(),
    decision: z.enum(["accepted", "rejected"]),
    expiresOn: z.union([z.literal("").transform(() => null), isoDate]),
    note: z.string().trim().max(500, "Please keep the note under 500 characters."),
  })
  .superRefine((d, ctx) => {
    if (d.decision === "rejected" && !d.note) {
      ctx.addIssue({ code: "custom", path: ["note"], message: "Tell the kitchen what to fix." });
    }
  });

export const KITCHEN_DECISIONS = [
  { value: "approved", label: "Approve" },
  { value: "rejected", label: "Send back to fix" },
  { value: "suspended", label: "Suspend" },
  { value: "removed", label: "Remove" },
] as const;

export const kitchenDecisionSchema = z
  .object({
    vendorId: z.uuid(),
    decision: z.enum(["approved", "rejected", "suspended", "removed"]),
    note: z.string().trim().max(1000, "Please keep the note under 1,000 characters."),
  })
  .superRefine((d, ctx) => {
    if (d.decision !== "approved" && !d.note) {
      ctx.addIssue({ code: "custom", path: ["note"], message: "Add a note the kitchen will see." });
    }
  });
