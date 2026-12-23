/** Outreach status of a kitchen prospect, mirrored by the check on kitchen_prospects.status. */
export const PROSPECT_STATUSES = [
  "not_contacted",
  "contacted",
  "interested",
  "joined",
  "declined",
  "do_not_contact",
  "not_a_fit",
] as const;
export type ProspectStatus = (typeof PROSPECT_STATUSES)[number];

export const PROSPECT_STATUS_LABEL: Record<ProspectStatus, string> = {
  not_contacted: "Not contacted",
  contacted: "Contacted",
  interested: "Interested",
  joined: "Joined",
  declined: "Declined",
  do_not_contact: "Do not contact",
  not_a_fit: "Not a tiffin service",
};

/** Statuses that must never be emailed. Mirrors prospect_emailable(). */
export const NO_EMAIL: readonly ProspectStatus[] = ["do_not_contact", "declined", "not_a_fit"];
