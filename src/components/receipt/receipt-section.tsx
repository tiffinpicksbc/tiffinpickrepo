import type { Receipt } from "@/lib/marketplace/receipts";
import { PrintButton } from "./print-button";
import { ReceiptDocument } from "./receipt-document";
import { ReceiptPrinter } from "./receipt-printer";

/**
 * The receipt on an order page: the founder's printer prints it on screen, and "Print or save as PDF" prints the real
 * receipt (`ReceiptDocument`, shown only on paper, so the printed copy is the actual receipt, never the drawing).
 */
export function ReceiptSection({ receipt, sample = false }: { receipt: Receipt; sample?: boolean }) {
  const printed = sample ? { ...receipt, message: "Sample receipt: nothing was ordered or paid" } : receipt;
  return (
    <>
      <ReceiptPrinter {...printed} className="mt-4 print:hidden" />
      <ReceiptDocument receipt={receipt} sample={sample} className="hidden print:block" />
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <PrintButton />
        <span className="text-sm text-muted print:hidden">or drag the torn-off receipt onto it</span>
      </div>
    </>
  );
}
