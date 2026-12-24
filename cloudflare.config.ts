import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "tiffinpickrepo",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-21",
    // node:crypto (rate-limit hashing) and process.env access to secrets.
    compatibilityFlags: ["nodejs_compat"],
    // Workers Logs. Query strings are redacted because sign-in links carry one-time tokens.
    observability: { enabled: true, redactQueryString: true },
    // Custom domains: Cloudflare creates the DNS records and certificates on deploy (the zones are on this
    // account). The app redirects www and tiffinpicks.com to https://tiffinpicks.ca (next.config.ts).
    domains: ["tiffinpicks.ca", "www.tiffinpicks.ca", "tiffinpicks.com", "www.tiffinpicks.com"],
    // Kept on as a fallback while the custom domains settle in (the Worker's workers.dev address).
    workersDev: true,
    previewUrls: false,
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      // Set with `pnpm exec cf secret put <NAME>` (or in the Cloudflare dashboard). Never commit values.
      SUPABASE_SERVICE_ROLE_KEY: bindings.secret(),
      RATE_LIMIT_SALT: bindings.secret(),
      // Scheduled jobs (/api/jobs/<name>). Set in Cloudflare by the founder on 2026-12-22; deploys keep only the
      // secrets declared here, so it must stay declared.
      JOBS_SECRET: bindings.secret(),
      // Stripe sandbox (test mode only until the founder says otherwise). Set in Cloudflare by the founder on
      // 2026-12-22. The publishable key is a Workers Builds build variable (NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY).
      STRIPE_SECRET_KEY: bindings.secret(),
      STRIPE_WEBHOOK_SECRET: bindings.secret(),
      STRIPE_CONNECT_WEBHOOK_SECRET: bindings.secret(),
      STRIPE_THIN_WEBHOOK_SECRET: bindings.secret(),
      // Site emails (Resend, from hello@tiffinpicks.ca). Set in Cloudflare by the founder on 2026-12-23.
      RESEND_API_KEY: bindings.secret(),
      // Our own Google sign-in client (Google shows tiffinpicks.ca, not Supabase's address). Set in Cloudflare by the
      // founder on 2026-12-24.
      GOOGLE_CLIENT_ID: bindings.secret(),
      GOOGLE_CLIENT_SECRET: bindings.secret(),
    },
  }),
});
