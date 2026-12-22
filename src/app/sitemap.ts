import type { MetadataRoute } from "next";
import { CITIES, citySlug } from "@/lib/constants/cities";
import { site } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: site.url, changeFrequency: "weekly", priority: 1 },
    { url: `${site.url}/vendors`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${site.url}/catering`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${site.url}/tiffin`, changeFrequency: "monthly", priority: 0.7 },
    ...CITIES.map((c) => ({
      url: `${site.url}/tiffin/${citySlug(c.value)}`,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    { url: `${site.url}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${site.url}/terms`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
