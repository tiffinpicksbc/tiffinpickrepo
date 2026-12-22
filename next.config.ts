import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// The browser never talks to Supabase directly (all data access is server-side),
// so connect-src only needs our own origin and Plausible.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://plausible.io${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self' https://plausible.io",
  "object-src 'none'",
  "base-uri 'self'",
  // Payout setup posts to our server, which redirects to Stripe's hosted onboarding.
  "form-action 'self' https://connect.stripe.com",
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
