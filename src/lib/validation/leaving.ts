import { z } from "zod";

/** Furthest out a kitchen can set its last delivery day, in days (mirrors leave_tiffin_picks()). */
export const MAX_NOTICE_DAYS = 60;

export const leaveSchema = z.object({
  lastDay: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick your last delivery day.")
    .refine((s) => !Number.isNaN(Date.parse(s)), "Pick your last delivery day."),
  reason: z.string().trim().max(500, "Keep it under 500 characters.").optional().default(""),
  confirm: z.literal("on", { message: "Tick the box to confirm." }),
});
