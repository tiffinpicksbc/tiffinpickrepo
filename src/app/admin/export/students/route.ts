import { exportCsv } from "@/server/admin/export";

export function GET() {
  return exportCsv("waitlist_students", [
    "created_at",
    "email",
    "first_name",
    "postal_prefix",
    "campus",
    "diet",
    "cuisines",
    "budget_range",
    "preferred_start",
    "phone",
    "consent_email",
    "consent_version",
    "consent_at",
  ]);
}
