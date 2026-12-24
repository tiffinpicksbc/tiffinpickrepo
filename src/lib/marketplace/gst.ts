import { z } from "zod";

// GST charged by kitchens registered for it (founder, 2026-12-24: each kitchen decides). A GST/HST number is the
// 9-digit business number, "RT" and a 4-digit account number, e.g. 123456789RT0001.

/** Takes out spaces and dashes and capitalizes, so "123 456 789 rt 0001" is accepted. */
export const normalizeGstNumber = (raw: string) => raw.replace(/[\s-]/g, "").toUpperCase();

export const GST_NUMBER = /^[0-9]{9}RT[0-9]{4}$/;

export const gstSettingsSchema = z
  .object({
    chargesGst: z.boolean(),
    gstNumber: z
      .string()
      .transform(normalizeGstNumber)
      .refine((v) => v === "" || GST_NUMBER.test(v), {
        message: "Enter your GST number as 9 digits, RT and 4 digits, like 123456789RT0001.",
      }),
  })
  .refine((v) => !v.chargesGst || v.gstNumber !== "", {
    message: "Enter your GST number to charge GST.",
    path: ["gstNumber"],
  });

/** "5%", "4.5%" from basis points. */
export const rateLabel = (bps: number) => `${Number((bps / 100).toFixed(2))}%`;

/** The receipt's tax line label: "GST (5%)". */
export const gstLabel = (bps: number | null | undefined) => (bps ? `GST (${rateLabel(bps)})` : "GST");
