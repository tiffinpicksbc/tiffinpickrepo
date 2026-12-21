export const site = {
  name: "Tiffin Picks",
  // Set per build (Cloudflare Workers Builds variable); used for canonical URLs and sign-in links.
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://tiffinpicks.ca",
  tagline: "Compare and order tiffin and catering from local kitchens",
  description:
    "Compare Indian tiffin services in Vancouver, Surrey, Burnaby and the Fraser Valley. Tiffin Picks helps students find permit-checked home-style kitchens that deliver near campus.",
  region: "Metro Vancouver and the Fraser Valley",
  // Forwarded to the founder's inbox by Cloudflare Email Routing.
  contactEmail: "hello@tiffinpicks.ca",
} as const;
