import { exportCsv } from "@/server/admin/export";

export function GET() {
  return exportCsv("waitlist_students", [
    "created_at",
    "email",
    "city",
    "town",
    "campus",
    "diets",
    "consent_email",
    "consent_version",
    "consent_at",
    // Collected by the first version of the form only.
    "first_name",
    "postal_prefix",
    "cuisines",
    "budget_range",
    "preferred_start",
    "phone",
  ]);
}
