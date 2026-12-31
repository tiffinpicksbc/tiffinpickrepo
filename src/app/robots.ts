import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/auth",
          "/api/",
          "/account",
          // The kitchen portal, never /kitchens (browse): a trailing slash or $ keeps them apart.
          "/kitchen$",
          "/kitchen/",
          "/k/",
          "/r/",
          "/stop-emails",
          "/stop-price-alerts",
          "/save",
        ],
      },
    ],
    sitemap: `${site.url}/sitemap.xml`,
  };
}
