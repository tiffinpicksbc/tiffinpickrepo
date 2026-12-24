"use client";

import { Button } from "@/components/ui/button";

/**
 * Opens the browser's print dialog, which also offers "Save as PDF". Only the receipt prints (globals.css). It is
 * also where a torn-off receipt from the printer can be dropped to print (`data-print-drop`, founder 2026-12-24).
 */
export function PrintButton() {
  return (
    <Button
      type="button"
      variant="secondary"
      data-print-drop
      className="transition-transform data-[drop-hover]:scale-105 data-[drop-hover]:border-brand data-[drop-hover]:bg-brand-soft data-[drop-hover]:ring-2 data-[drop-hover]:ring-brand print:hidden"
      onClick={() => window.print()}
    >
      Print or save as PDF
    </Button>
  );
}
