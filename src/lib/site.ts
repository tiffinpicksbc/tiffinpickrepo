export const site = {
  name: "Tiffin Picks",
  // Set per build (Cloudflare Workers Builds variable); used for canonical URLs and sign-in links.
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://tiffinpicks.ca",
  tagline: "Compare and order tiffin and catering from local kitchens",
  description:
    "Compare tiffin and meal plans from local kitchens across Metro Vancouver and the Fraser Valley: Indian tiffin, balanced meals and high-protein plans. Permit-checked kitchens, delivered to you.",
  region: "Metro Vancouver and the Fraser Valley",
  // Forwarded to the founder's inbox by Cloudflare Email Routing.
  contactEmail: "hello@tiffinpicks.ca",
} as const;
