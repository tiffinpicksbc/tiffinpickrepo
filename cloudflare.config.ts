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
    // Public URL until tiffinpicks.ca is attached: https://tiffinpickrepo.arpit-chavhan.workers.dev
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
    },
  }),
});
