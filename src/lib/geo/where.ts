import { shortCityLabel } from "@/lib/constants/cities";

/** Where a customer signed up: a city we serve, and the town they typed (alone for a town outside our cities). */
export type Where = { city: string | null; town: string | null };

/** The kitchens page for where a customer is: their city, nearest first from their town. */
export function kitchensHref(where: Where) {
  const q = new URLSearchParams();
  if (where.city) q.set("city", where.city);
  if (where.town) q.set("town", where.town);
  return `/kitchens?${q}`;
}

/** "Surrey", or the town's own name when it isn't in a city we serve. */
export const whereLabel = (where: Where) => (where.city ? shortCityLabel(where.city) : (where.town ?? null));
