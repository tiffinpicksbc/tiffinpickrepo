# Phase 2 plan: the MVP marketplace

**Status: DRAFT, waiting for founder approval. Nothing here is built.**
The schema is proposed in [`schema-draft.sql`](./schema-draft.sql) (not applied; it lives outside
`supabase/migrations`).

## Goal

Customers find a permit-checked kitchen, pay for a plan, and get meals delivered by the kitchen. Kitchens sign
up, get approved, manage menus and orders, and get paid less our commission. Admins approve kitchens, handle
problems and run payouts. Stripe stays in **test mode** throughout.

## How it fits together

- **One app, three areas:** `/` and `/kitchens/...` for customers, `/kitchen` (vendor portal), `/admin`.
  The `/demo` pages become the real pages, and the sample kitchens move to local seed data only.
- **Sign-in:** Supabase email magic links, as admin uses today. One account role per person
  (customer, vendor or admin), stored in `profiles`.
- **Payments (Stripe Connect):**
  - Each kitchen gets an **Express** account. Stripe handles identity checks and bank details, so we never
    see them.
  - The customer pays the full plan up front through **Stripe Checkout**. The money is held on our
    platform account.
  - **Payouts every week** for meals actually delivered, minus commission and minus any refunds caused by
    that kitchen, through Stripe transfers that an admin approves.
  - This matches the rules: commission comes from the database, and vendor-failure refunds come off the
    next payout.
- **Plans are prepaid packs of meals** (trial, weekly, monthly), not Stripe subscriptions. Skips and
  pauses move meals to later dates, and cancelling refunds the meals not yet delivered. This keeps billing
  simple and makes partial refunds exact.
- **Kitchens go live only when** an admin has approved them and accepted a current permit document, and
  Stripe has enabled their payouts (`vendor_is_live()` in the schema). Only then does "Permit checked"
  appear. When a permit expires, the kitchen is hidden automatically.

## Milestones

Each milestone is a few pull requests. Migrations use expand then contract, every table gets explicit
grants and an RLS test for each policy, and every milestone ends with E2E tests on a phone-sized screen.

1. **Kitchen onboarding (vendor portal 1).**
   - Kitchen sign-up and profile.
   - Permit upload to a private bucket.
   - Accepting the agreement (placeholder text marked DRAFT).
   - Admin review queue: approve, reject, suspend or remove, all logged in `audit_log`.
   - Permit expiry tracking.
   - Stripe Express onboarding.
2. **Menus and plans (vendor portal 2).**
   - Menu items and plans with prices.
   - Delivery cities, days and time windows; delivery fee, minimum order, daily capacity and closed dates.
   - Allergen declarations.
3. **Browse and compare (customer app 1).**
   - The demo screens switch to live kitchens.
   - Filters: city, diet, allergens, price, delivery day, trial available.
   - The compare table gains the rows the brief lists. Each column gets an Order button.
4. **Checkout and My orders (customer app 2).**
   - Choose a plan and start date, then pay with Stripe Checkout. Stripe webhooks are stored once each in
     `stripe_events`, so a retried webhook never applies twice.
   - Order confirmation email through Resend.
   - My orders: pause, skip or cancel before the cutoff.
5. **Kitchen orders and delivery list.**
   - Accept or decline new orders. Declining refunds the customer in full.
   - A daily delivery list grouped by area.
   - Mark orders out for delivery, delivered or failed.
6. **Problems, reviews and money.**
   - Customers report an issue, with a photo.
   - Admins refund and record the deduction from the kitchen.
   - Reviews only after a delivered meal.
   - Weekly payout run (admins check, then approve).
   - Earnings page for kitchens.
   - Basic admin metrics.
7. **Catering.** A customer sends an event request, matching kitchens send quotes, and the customer
   accepts one and pays through the same checkout.

## Decisions I need from you

1. **Commission rate** to start with, for example 15%. It can be changed in the database at any time, and
   each order keeps the rate it was placed at.
2. **Order cutoff:** how late a customer can skip or change the next day's meal. I suggest 12 hours before
   the delivery window.
3. **Cancellation:** refund every meal not yet delivered, or keep a fee?
4. **Delivery fee:** each kitchen sets its own, charged once per order. Fine?
5. **Payout schedule:** weekly on Mondays for the week before. Fine?
6. **Catering payment:** the full amount when the customer accepts a quote (my suggestion), or a deposit?
7. **Order of milestones:** catering last, as above, or sooner?

## Needs outside advice before launch (not before building)

- **Sales tax:** whether GST applies to meals sold through a platform, and who collects it, the kitchen
  or Tiffin Picks. Ask an accountant. The `tax_cents` column exists, but no tax is charged until you
  confirm.
- **Legal:** a BC lawyer must write the vendor agreement, customer terms, refund policy and allergen
  wording.
- **Health authorities:** which documents count as a valid permit for home kitchens and caterers. Confirm
  with Fraser Health and Vancouver Coastal Health.
- **Stripe live mode:** only when you say so.

## Not in the MVP (unchanged)

Driver app or live tracking, cash on delivery, loyalty, in-app chat, native apps, unverified kitchens.
