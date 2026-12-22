import { z } from "zod";
import { CITIES } from "@/lib/constants/cities";

const cityValues = CITIES.map((c) => c.value) as [string, ...string[]];

/** Admin switch for one city: open or close ordering there. */
export const cityOrderingSchema = z.object({
  city: z.enum(cityValues),
  open: z.enum(["true", "false"]).transform((v) => v === "true"),
});
