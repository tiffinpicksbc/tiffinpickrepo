export const VENDOR_STATUSES = [
  { value: "draft", label: "Signing up" },
  { value: "submitted", label: "Waiting for review" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "suspended", label: "Suspended" },
  { value: "removed", label: "Removed" },
] as const;

export const vendorStatusLabel = (value: string) =>
  VENDOR_STATUSES.find((s) => s.value === value)?.label ?? value;
