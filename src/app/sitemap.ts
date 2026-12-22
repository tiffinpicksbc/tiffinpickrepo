import type { MetadataRoute } from "next";
import { citySlug } from "@/lib/constants/cities";
import { cityOptions } from "@/server/cities";
import { site } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const cities = await cityOptions();
  return [
    { url: site.url, changeFrequency: "weekly", priority: 1 },
    { url: `${site.url}/vendors`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${site.url}/catering`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${site.url}/tiffin`, changeFrequency: "monthly", priority: 0.7 },
    ...cities.map((c) => ({
      url: `${site.url}/tiffin/${citySlug(c.value)}`,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    { url: `${site.url}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${site.url}/terms`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
