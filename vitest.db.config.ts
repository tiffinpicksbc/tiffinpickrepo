import { defineConfig } from "vitest/config";

// RLS and database tests. Needs the local Supabase stack: `pnpm exec supabase start`.
export default defineConfig({
  test: { include: ["supabase/tests/**/*.test.ts"], environment: "node", fileParallelism: false },
});
