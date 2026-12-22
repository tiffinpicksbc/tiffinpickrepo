import { z } from "zod";
import { cityValue, REGIONS } from "@/lib/constants/cities";

/** Admin switch for one city: open or close ordering there. */
export const cityOrderingSchema = z.object({
  city: cityValue(),
  open: z.enum(["true", "false"]).transform((v) => v === "true"),
});

/** A city an admin adds: its name, region and the health authority that issues food permits there. */
export const newCitySchema = z.object({
  label: z
    .string()
    .trim()
    .min(2, "Enter the city's name.")
    .max(60, "Keep the name under 60 characters.")
    .regex(/^[A-Za-z]/, "Start the name with a letter."),
  region: z.enum(REGIONS.map((r) => r.value) as [string, ...string[]], "Pick the region."),
  healthAuthority: z.enum(["fraser", "vch"], "Pick who issues food permits there."),
});
