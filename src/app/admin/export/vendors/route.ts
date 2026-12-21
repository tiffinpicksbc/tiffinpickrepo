import { exportCsv } from "@/server/admin/export";

export function GET() {
  return exportCsv("waitlist_vendors", [
    "created_at",
    "business_name",
    "contact_name",
    "email",
    "phone",
    "cuisines",
    "delivery_areas",
    "permit_status",
    "permit_authority",
    "already_delivers",
    "daily_capacity",
    "consent_email",
    "consent_at",
  ]);
}
