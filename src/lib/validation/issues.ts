import { z } from "zod";
import { dollarsToCents } from "@/lib/validation/menu";

export const ISSUE_KINDS = [
  { value: "missing", label: "Meal didn't arrive" },
  { value: "late", label: "Arrived late" },
  { value: "wrong_item", label: "Wrong or missing items" },
  { value: "quality", label: "Food quality" },
  { value: "allergen", label: "Allergen concern" },
  { value: "other", label: "Something else" },
] as const;

export const ISSUE_STATUS_LABELS: Record<string, string> = {
  open: "Waiting for the kitchen's answer",
  resolved: "Refunded by the kitchen",
  rejected: "The kitchen answered: no refund",
};

export const issueKindLabel = (value: string) => ISSUE_KINDS.find((k) => k.value === value)?.label ?? value;

export const reportIssueSchema = z.object({
  deliveryId: z.uuid(),
  kind: z.enum(ISSUE_KINDS.map((k) => k.value) as [string, ...string[]], "Please pick what went wrong."),
  description: z
    .string()
    .trim()
    .min(10, "Please tell us a little more (at least 10 characters).")
    .max(1000, "Please keep this under 1,000 characters."),
});

/** The kitchen's answer. The refund is typed in dollars; no refund needs a note for the customer. */
export const answerIssueSchema = z
  .object({
    issueId: z.uuid(),
    refund: z
      .string()
      .trim()
      .transform((v, ctx) => {
        if (v === "") return 0;
        const cents = dollarsToCents(v);
        if (cents === null) {
          ctx.addIssue({ code: "custom", message: "Enter an amount like 12.50, or 0." });
          return z.NEVER;
        }
        return cents;
      }),
    note: z.string().trim().max(1000, "Please keep the note under 1,000 characters."),
  })
  .refine((v) => v.refund > 0 || v.note.length >= 5, {
    path: ["note"],
    message: "Tell the customer why there is no refund.",
  });

export const adjustmentSchema = z.object({
  vendorId: z.uuid(),
  /** One-time key from the form, so a double submit moves money once. */
  key: z.uuid(),
  direction: z.enum(["deduct", "credit"]),
  amount: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const cents = dollarsToCents(v);
      if (!cents) {
        ctx.addIssue({ code: "custom", message: "Enter an amount like 25.00." });
        return z.NEVER;
      }
      return cents;
    }),
  note: z.string().trim().min(5, "Say why, so the kitchen understands.").max(300),
});
