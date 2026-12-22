import { z } from "zod";

export const RATINGS = [
  { name: "taste", label: "Taste" },
  { name: "portion", label: "Portion" },
  { name: "onTime", label: "On time" },
] as const;

const score = (label: string) =>
  z.coerce
    .number(`Please rate ${label.toLowerCase()}.`)
    .int()
    .min(1, `Please rate ${label.toLowerCase()}.`)
    .max(5, `Please rate ${label.toLowerCase()}.`);

export const reviewSchema = z.object({
  orderId: z.uuid(),
  taste: score("Taste"),
  portion: score("Portion"),
  onTime: score("On time"),
  comment: z.string().trim().max(1000, "Please keep your review under 1,000 characters."),
});

export const hideReviewSchema = z.object({
  reviewId: z.uuid(),
  vendorId: z.uuid(),
  hidden: z.enum(["true", "false"]).transform((v) => v === "true"),
  reason: z.string().trim().max(300),
});

/** 4.25 → "4.3". Averages come rounded to one decimal from the database. */
export const ratingLabel = (n: number) => n.toFixed(1);
