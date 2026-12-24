// The Worker's bindings, as vinext exposes them in server code (`import { env } from "cloudflare:workers"`). Only
// what this app reads is typed; see cloudflare.config.ts for the bindings themselves.
declare module "cloudflare:workers" {
  /** Workers AI (`AI` in cloudflare.config.ts). */
  interface WorkersAi {
    run(model: string, input: Record<string, unknown>): Promise<unknown>;
  }
  export const env: { AI?: WorkersAi } & Record<string, unknown>;
}
