"use client";

import { Button } from "@/components/ui/button";

/** Opens the browser's print dialog, which also offers "Save as PDF". Only the receipt prints (globals.css). */
export function PrintButton() {
  return (
    <Button type="button" variant="secondary" className="print:hidden" onClick={() => window.print()}>
      Print or save as PDF
    </Button>
  );
}
