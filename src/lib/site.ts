// Production sets NEXT_PUBLIC_SITE_URL. Vercel previews fall back to their own deployment URL.
const vercelUrl = process.env.NEXT_PUBLIC_VERCEL_URL;

export const site = {
  name: "Tiffin Picks",
  url: process.env.NEXT_PUBLIC_SITE_URL || (vercelUrl ? `https://${vercelUrl}` : "https://tiffinpicks.ca"),
  tagline: "Compare and order tiffin and catering from local kitchens",
  description:
    "Compare Indian tiffin services in Vancouver, Surrey, Burnaby and the Fraser Valley. Tiffin Picks helps students find permit-checked home-style kitchens that deliver near campus.",
  region: "Metro Vancouver and the Fraser Valley",
  // TODO(founder): confirm the public contact address before launch.
  contactEmail: "hello@tiffinpicks.ca",
} as const;
