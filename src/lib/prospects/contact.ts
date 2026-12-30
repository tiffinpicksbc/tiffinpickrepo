// Contact filter and the email to write to on /admin/prospects (founder, 2026-12-30: "filter on prospects which has
// email, website or no contact mention or phone number"; "when I click on email, it should pick up the email id").
// Pure, so it is unit-tested. A contact counts whether it was saved, found by "Check for updates" and not applied
// yet, or written in the admin's notes.

export const CONTACT_FILTERS = [
  { value: "email", label: "Has email" },
  { value: "phone", label: "Has phone" },
  { value: "website", label: "Has website" },
  { value: "none", label: "No contact" },
] as const;
export type ContactFilter = (typeof CONTACT_FILTERS)[number]["value"];

export type ContactRow = {
  email: string | null;
  phone: string | null;
  website: string | null;
  instagram: string | null;
  notes: string | null;
  latest_check: unknown;
};

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i;
const PHONE = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/;

const found = (row: ContactRow, key: "email" | "phone") => {
  const check = row.latest_check;
  const v = check && typeof check === "object" ? (check as Record<string, unknown>)[key] : undefined;
  return typeof v === "string" && v ? v : null;
};

export type ContactEmail = { email: string; from: "saved" | "website check" | "notes" };

/** The email to write to: the saved one, else the one their website showed, else one written in the notes. */
export function contactEmail(row: ContactRow): ContactEmail | null {
  if (row.email) return { email: row.email, from: "saved" };
  const checked = found(row, "email");
  if (checked) return { email: checked, from: "website check" };
  const noted = row.notes?.match(EMAIL)?.[0];
  return noted ? { email: noted.toLowerCase(), from: "notes" } : null;
}

const hasPhone = (row: ContactRow) =>
  !!(row.phone || found(row, "phone") || (row.notes && PHONE.test(row.notes)));

/** Whether a prospect matches a contact filter. "No contact" means no email, phone, website or Instagram. */
export function matchesContact(row: ContactRow, filter: ContactFilter): boolean {
  const email = !!contactEmail(row);
  const phone = hasPhone(row);
  if (filter === "email") return email;
  if (filter === "phone") return phone;
  if (filter === "website") return !!row.website;
  return !email && !phone && !row.website && !row.instagram;
}

export const isContactFilter = (v: unknown): v is ContactFilter => CONTACT_FILTERS.some((f) => f.value === v);

/** How many prospects one "Check all websites" press reads (each up to 3 pages, inside Cloudflare's free limits). */
export const CHECK_ALL_BATCH = 6;

/**
 * Whether "Check all websites" may copy a check onto the prospect by itself (founder, 2026-12-30: "search for entire
 * vendors and update the contact accordingly"): only when it fills a missing phone or email and changes nothing
 * already saved. A different phone or email waits for an admin's "Use these".
 */
export function fillsMissingContact(
  saved: { phone: string | null; email: string | null },
  found: { phone?: string; email?: string; error?: string },
): boolean {
  if (found.error) return false;
  const differs = (a: string | null, b: string | undefined) =>
    !!a && !!b && a.toLowerCase() !== b.toLowerCase();
  if (differs(saved.phone, found.phone) || differs(saved.email, found.email)) return false;
  return (!saved.phone && !!found.phone) || (!saved.email && !!found.email);
}
