import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/** The Supabase project's origin (a build variable), or any hosted Supabase project if it isn't set. */
function supabaseOrigin(): string {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin;
  } catch {
    return "https://*.supabase.co";
  }
}
const storageOrigin = supabaseOrigin();

// The browser never talks to Supabase directly (all data access is server-side),
// so connect-src only needs our own origin, Plausible, Stripe (Connect.js) and Clever Puffin (the shared "Ask them to
// join" count, which the visitor's own browser adds to).
const csp = [
  "default-src 'self'",
  // Stripe Connect.js (embedded payout onboarding in the kitchen portal) loads from connect-js.stripe.com and
  // js.stripe.com and renders in their frames.
  `script-src 'self' 'unsafe-inline' https://plausible.io https://connect-js.stripe.com https://js.stripe.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // Private photos (customers' problem photos, drop-off photos, permits) open through 5-minute signed links on
  // Supabase Storage; without its origin here the browser blocked them (found in testing, 2026-12-24).
  `img-src 'self' data: blob: https://*.stripe.com ${storageOrigin}`,
  "font-src 'self'",
  "connect-src 'self' https://plausible.io https://api.stripe.com https://connect-js.stripe.com https://cleverpuffin.ca",
  "frame-src https://connect-js.stripe.com https://js.stripe.com",
  "object-src 'none'",
  "base-uri 'self'",
  // The "open your payouts dashboard" button posts to our server, which redirects to Stripe's Express dashboard.
  // "Continue with Google" posts to our server, which redirects to Supabase Auth and on to Google's sign-in page.
  `form-action 'self' https://connect.stripe.com ${storageOrigin} https://accounts.google.com`,
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

// Read by vinext (Vite) at build time: headers and redirects apply on Cloudflare Workers.
const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Titles, descriptions and canonical links go in the <head> for every visitor, Googlebot included. By default
  // they stream into the body for Googlebot on dynamic pages (city pages, /kitchens), found 2026-12-24.
  htmlLimitedBots: /.*/,
  // Kitchens upload permit photos and PDFs (up to 10 MB) through a server action.
  experimental: { serverActions: { bodySizeLimit: "11mb" } },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async redirects() {
    // tiffinpicks.com and www variants redirect to the primary domain.
    return ["tiffinpicks.com", "www.tiffinpicks.com", "www.tiffinpicks.ca"].map((host) => ({
      source: "/:path*",
      has: [{ type: "host" as const, value: host }],
      destination: "https://tiffinpicks.ca/:path*",
      permanent: true,
    }));
  },
};

export default nextConfig;
