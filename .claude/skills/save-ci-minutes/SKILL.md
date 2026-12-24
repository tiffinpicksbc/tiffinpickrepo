---
name: save-ci-minutes
description: Keep GitHub Actions inside the free monthly minutes. Use before pushing a branch, opening or updating a pull request, re-running CI, dispatching the Supabase migrations workflow, landing (merging) a pull request, or changing anything in .github/workflows.
---

# Save CI minutes

The founder can't spend extra money (2026-12-24). In December 2026 GitHub Actions ran out of the free 2,000
minutes on 21 December and stopped every job (tests, migrations, scheduled jobs) until the next month, because
the account's Actions budget is $0. Whether the repository is public (unlimited minutes) or private (2,000 a
month), work as if every minute counts: the founder may make it private again at any time.

## What a run costs

- One CI run is about 14 billed minutes: secret scan ~1, lint/types/unit ~1-2, RLS + E2E ~12 (E2E alone ~10).
- Every job is billed rounded **up** to a whole minute, so many tiny jobs cost more than they look.
- Scheduled jobs (`jobs.yml`): about 150 minutes a month. Migrations: about 1 minute a run.
- A month of normal work must fit in about 1,500 minutes, leaving room for the scheduled jobs: roughly
  **100 CI runs**. Count before you push.

## Rules

1. **Test locally first, push once.** Before the first push of a branch, run everything here:
   `pnpm -s typecheck && pnpm -s lint && pnpm -s format:check && pnpm -s test`, `pnpm -s test:db` after
   `pnpm exec supabase db reset`, and the E2E files the change touches (the full suite for anything shared:
   layout, auth, checkout, migrations). CI is the check, not the place to find out.
2. **No work-in-progress pushes to a branch with an open pull request.** Each push is a full run. Batch fixes
   into one commit and push when all of it passes locally. Open the pull request only when the branch is ready.
3. **Never re-run CI to "see if it passes".** Re-run only when the failure was GitHub's own (runner lost,
   network, billing block) and the code hasn't changed. A flaky test gets fixed, not retried.
4. **Merge `main` into a branch only when needed**: when the branch has a migration that must come after one
   on `main`, when GitHub reports a conflict, or when `main` changed files this branch also changes. Each
   merge-and-push is a full run.
5. **Land pull requests in an order that avoids re-runs**: one that others depend on first, then update the
   rest once. Don't update three branches from `main` after every merge.
6. **Dispatch the Supabase migrations workflow once per branch**, only when CI on that branch already passed
   locally, right before merging (land.sh `migrate`). Don't dispatch it to "check".
7. **Docs-only changes** (`*.md`, `docs/`, `.claude/`) don't run CI (`paths-ignore` in `ci.yml`): merge
   them without waiting for checks. Keep them out of code pull requests only when that saves a run anyway.
8. **Pushes to `main` run only the secret scan and the quick checks**; RLS and E2E ran in the pull
   request. So never merge a branch that is behind `main` in a way that changes tested code without a fresh
   PR run (rule 4).
9. **Workflow changes** (`.github/workflows/*`): before adding a job, a schedule or a matrix, work out its
   monthly minutes and say them in the pull request. Prefer one job with several steps over several jobs
   (each job pays its own start-up and its own rounding). Keep `concurrency` with `cancel-in-progress` on CI.
10. **Watch the budget.** GitHub's usage page (account Settings, Billing and licensing, Usage) is the founder's;
    this session can't read it. If a run fails with "recent account payments have failed or your spending
    limit needs to be increased", the minutes are used up: stop pushing, keep working and testing locally,
    and tell the founder which pull requests are waiting. Never ask the founder to raise the $0 budget.

## Next saving to make

E2E runs one test at a time (`workers: 1` in `playwright.config.ts`). Two at a time took the full suite from 7 to 4
minutes locally (2026-12-24), but 3 tests failed because they share data: `browse.spec.ts` (customers browse listed
kitchens), `waitlist.spec.ts` (rate limit) and `plan-templates.spec.ts`. Make those independent first, then set
`workers: process.env.CI ? 2 : 1` and run the full suite twice locally before pushing.

## Before you push, ask

- Did everything this change can break pass locally?
- Is this the last push this branch needs?
- Does this push need CI at all (docs only)?
