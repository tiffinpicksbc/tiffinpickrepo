import { z } from "zod";
import { CITIES } from "@/lib/constants/cities";
import { optionalText, requiredPhone } from "@/lib/validation/fields";

/** The delivery details a customer gives at checkout. Prices are never taken from the form. */
export const orderFormSchema = z.object({
  planId: z.uuid("Please pick a plan."),
  name: z.string().trim().min(1, "Please enter your name.").max(80, "Please keep this under 80 characters."),
  phone: requiredPhone,
  city: z.enum(CITIES.map((c) => c.value) as [string, ...string[]], "Please pick your city."),
  address: z
    .string()
    .trim()
    .min(5, "Please enter the full delivery address.")
    .max(300, "Please keep this under 300 characters."),
  notes: optionalText(300),
  startsOn: z.iso.date("Please pick a start date."),
});

export type OrderForm = z.infer<typeof orderFormSchema>;
