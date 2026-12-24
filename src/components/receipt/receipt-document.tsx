import type { Receipt, ReceiptLine } from "@/lib/marketplace/receipts";
import { receiptMoney } from "@/lib/marketplace/receipts";
import { cn } from "@/lib/cn";

// The real receipt for an order (founder, 2026-12-24: "the print should be actual receipt not the dummy copy"):
// the same lines that are emailed when the order is paid. `data-print` makes it the only thing on the printed
// page (globals.css), so "Print" or "Save as PDF" gives just the receipt.

export function ReceiptDocument({
  receipt: r,
  className,
  sample = false,
}: {
  receipt: Receipt;
  className?: string;
  /** The demo's receipt: says so on top and in the footer, since nothing was paid. */
  sample?: boolean;
}) {
  return (
    <article
      data-print
      aria-label={`Receipt for order ${r.orderNumber}`}
      className={cn(
        "w-full max-w-md rounded-2xl border border-steel bg-white p-6 text-ink shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none",
        className,
      )}
    >
      <header className="border-b border-dashed border-steel pb-4">
        {sample && (
          <p className="mb-3 rounded-lg bg-turmeric-soft px-3 py-2 text-sm font-semibold">
            Sample receipt: nothing was ordered or paid
          </p>
        )}
        <p className="text-sm text-muted">Receipt</p>
        <h2 className="mt-1 text-xl font-bold">{r.store}</h2>
        {r.address && <p className="text-sm text-muted">{r.address}</p>}
        {r.taxNumber && <p className="text-sm text-muted">GST no. {r.taxNumber}</p>}
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">Order</dt>
          <dd className="font-semibold">{r.orderNumber}</dd>
          {r.date && (
            <>
              <dt className="text-muted">Paid</dt>
              <dd>{r.date}</dd>
            </>
          )}
          {r.detail && (
            <>
              <dt className="text-muted">Plan</dt>
              <dd>{r.detail}</dd>
            </>
          )}
        </dl>
      </header>
      <dl className="mt-4 space-y-2 text-sm">
        {r.items.map((l, i) => (
          <Line key={i} line={l} />
        ))}
      </dl>
      <dl className="mt-4 border-t border-steel pt-3 text-base">
        <Line line={{ ...r.total, strong: true }} />
      </dl>
      {r.after.length > 0 && (
        <dl className="mt-3 space-y-2 border-t border-dashed border-steel pt-3 text-sm">
          {r.after.map((l, i) => (
            <Line key={i} line={l} />
          ))}
        </dl>
      )}
      <footer className="mt-5 border-t border-dashed border-steel pt-4 text-xs text-muted">
        <p>{r.message}</p>
        <p className="mt-1">
          {sample
            ? "Amounts in Canadian dollars. On a real order you pay by card through Tiffin Picks, tiffinpicks.ca."
            : "Amounts in Canadian dollars. Paid by card through Tiffin Picks, tiffinpicks.ca."}
        </p>
      </footer>
    </article>
  );
}

function Line({ line }: { line: ReceiptLine }) {
  return (
    <div className={cn("flex justify-between gap-4", line.strong && "font-semibold")}>
      <dt>{line.label}</dt>
      <dd className="tabular-nums">{receiptMoney(line.cents)}</dd>
    </div>
  );
}
