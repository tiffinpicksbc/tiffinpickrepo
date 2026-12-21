import { exportCsv } from "@/server/admin/export";

export function GET() {
  return exportCsv("waitlist_vendors", [
    "created_at",
    "business_name",
    "contact_name",
    "email",
    "phone",
    "city",
    "delivery_areas",
    "permit_status",
    "consent_email",
    "consent_version",
    "consent_at",
    // Collected by the first version of the form only.
    "cuisines",
    "permit_authority",
    "already_delivers",
    "daily_capacity",
  ]);
}
