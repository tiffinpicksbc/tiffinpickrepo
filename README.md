# Tiffin Picks

Compare and order tiffin and catering from local kitchens in Metro Vancouver and the Fraser Valley.
Primary domain: **tiffinpicks.ca** (tiffinpicks.com redirects to it).

**Status: Phase 1.** Landing page, customer waitlist, kitchen interest form, a demo with sample
kitchens (`/demo`) and a private admin dashboard that shows demand per city. The marketplace (Phase 2) is
not built yet.

## Stack

Next.js 16 App Router on [vinext](https://github.com/cloudflare/vinext) (Vite) · Cloudflare Workers ·
TypeScript (strict) · Tailwind CSS 4 · Supabase (Postgres, Auth, RLS) · Zod · Vitest · Playwright with axe ·
GitHub Actions.

## How the data is protected

- **Row Level Security is on for every table.** CI fails if a table in `public` does not have it.
- **The public forms never write with the public key.** A server action validates the input (Zod), checks
  the hidden honeypot field and a per-IP rate limit (5 per 10 minutes, IPs stored only as salted hashes),
  then inserts with the service-role key. The `anon` role has no access to any table, so nobody can skip
  those checks by calling Supabase directly.
- **Admins read through RLS.** The dashboard uses the admin's own session. Policies allow reads only when
  `profiles.role = 'admin'`. Admin CSV exports are written to the append-only `audit_log`.
- **Data minimisation.** Customers give only an email and a city (campus and diet are optional); no
  address or postal code is collected. Email consent (CASL) is opt-in. Each opt-in stores the exact wording, its version and a timestamp.
- **The browser never talks to Supabase.** The service-role key is only read in `src/server/`, which imports
  `server-only`. The Content-Security-Policy allows connections only to this site and Plausible.

## Local development

Requires Node 20+, pnpm and Docker.

```bash
pnpm install
```

```bash
pnpm exec supabase start
```

That starts a local Supabase stack, applies `supabase/migrations` and loads `supabase/seed.sql` (sample
data, local only). Then create `.env.local`:

```bash
cp .env.example .env.local
```

Fill it in from `pnpm exec supabase status -o env`: `API_URL`, `PUBLISHABLE_KEY` and `SECRET_KEY`, and set
`NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000` and `RATE_LIMIT_SALT` (`openssl rand -hex 32`).

```bash
pnpm dev
```

Open http://127.0.0.1:3000 (use `127.0.0.1`, not `localhost`, so sign-in cookies match).

### Signing in to the admin dashboard locally

1. Go to http://127.0.0.1:3000/admin/login and request a link for an email address.
   Accounts are never created from this form, so first create the user in local Studio, or use the SQL
   in "Make someone an admin" below after they exist.
2. Local emails are caught by Mailpit at http://127.0.0.1:54324.

## Commands

| Command                     | What it does                                                                |
| --------------------------- | --------------------------------------------------------------------------- |
| `pnpm dev`                  | Run the app locally                                                         |
| `pnpm build` / `pnpm start` | Production build and server                                                 |
| `pnpm lint` / `pnpm format` | ESLint / Prettier                                                           |
| `pnpm typecheck`            | TypeScript, including generated route types                                 |
| `pnpm test`                 | Unit tests (validation, CSV export, demand matching)                        |
| `pnpm test:db`              | RLS and constraint tests against local Supabase                             |
| `pnpm test:e2e`             | Playwright on a phone and a desktop viewport, with axe accessibility checks |
| `pnpm db:reset`             | Re-apply all migrations and sample seed data locally                        |
| `pnpm db:types`             | Regenerate `src/lib/database.types.ts` from the local schema                |

## Database changes

Never change the schema in the Supabase dashboard. Always use a migration:

```bash
pnpm exec supabase migration new describe_the_change
```

Then edit the new file, run `pnpm db:reset && pnpm db:types && pnpm test:db`, and commit the migration and
the regenerated types together.

## Hosted Supabase (Canada Central)

Schema changes reach the hosted project only through `.github/workflows/supabase-migrations.yml`. It runs
`supabase db push` when files in `supabase/migrations` change on `main`, or when you run it from the
Actions tab. Seed data is never pushed.

One-time set-up in GitHub (**Settings → Environments → New environment → `production`**):

1. Add yourself under **Required reviewers**, so every migration waits for your approval.
2. Add these **environment secrets**:
   - `SUPABASE_ACCESS_TOKEN`: a personal access token from the Supabase dashboard (Account → Access
     Tokens).
   - `SUPABASE_DB_PASSWORD`: the database password of the project.
3. Add an **environment variable**: `SUPABASE_PROJECT_ID` = your project ref (the ID in the dashboard URL).

In the Supabase dashboard, under **Authentication → URL Configuration**:

- **Site URL:** `https://tiffinpicks.ca`
- **Redirect URLs:** `https://tiffinpicks.ca/auth/confirm`, plus the Worker's `workers.dev` URL while
  testing.

### Make someone an admin

The admin must exist as a user first: add them under **Authentication → Users**. Then run this in the
SQL editor:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'founder@example.com');
```

Roles cannot be changed from the app, not even by an admin.

## Deploying to Cloudflare Workers

The app is built with vinext, which runs Next.js App Router code on Vite and produces a Cloudflare Worker.
The Worker is defined in `cloudflare.config.ts` (deployed with Cloudflare's `cf` CLI, not Wrangler).
`pnpm build && pnpm start` runs the production Worker locally in `workerd`.

Deployments use **Workers Builds**: the Worker `tiffinpickrepo` is connected to this GitHub repository.
In the Cloudflare dashboard (**Workers & Pages → tiffinpickrepo → Settings**):

1. **Build → Branch control:** production branch `main`.
2. **Build → Build configuration:**
   - Build command: leave empty (the deploy command builds).
   - Deploy command: `pnpm run deploy`
3. **Build → Variables** (build time; inlined into the browser bundle, so public values only):
   - `NEXT_PUBLIC_SITE_URL=https://tiffinpicks.ca`
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `NEXT_PUBLIC_PLAUSIBLE_DOMAIN=tiffinpicks.ca`: optional, after adding the site in Plausible.
4. **Variables and Secrets** (runtime; choose type **Secret**):
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `RATE_LIMIT_SALT`: generate with `openssl rand -hex 32`.
5. **Domains:** declared in `cloudflare.config.ts` (`tiffinpicks.ca`, `tiffinpicks.com` and their `www`
   hosts). Each deploy attaches them; the app redirects all but `tiffinpicks.ca` to it. Change domains in
   that file, not in the dashboard, or the next deploy will report a conflict.

## Email

`hello@tiffinpicks.ca` is the public contact address. Cloudflare **Email Routing** on the `tiffinpicks.ca`
zone forwards it to the founder's Gmail inbox; the destination address must be verified once from the
email Cloudflare sends. Replies go out as `hello@tiffinpicks.ca` through Gmail's **Send mail as**, using
Cloudflare Email Sending over SMTP (`smtp.mx.cloudflare.net`, port 465, SSL, user `api_token`, password
a Cloudflare API token with only the **Email Sending: Edit** permission). Sending to any recipient needs the
Workers Paid plan. The same SMTP settings can serve Supabase Auth emails (**Authentication → SMTP Settings**)
so sign-in links come from `hello@tiffinpicks.ca`.

Workers Logs are on, with query strings redacted, because sign-in links carry one-time tokens.

## Open legal and compliance items

These are placeholders, not final text. Search the code for `TODO(legal)` and `TODO(compliance)`.

- The privacy policy, terms and CASL consent wording must be reviewed by a BC lawyer.
- Permit requirements must be confirmed with Fraser Health and Vancouver Coastal Health.
- "Permit checked" may be shown only for vendors whose documents an admin has reviewed. Phase 2 builds
  that review.
