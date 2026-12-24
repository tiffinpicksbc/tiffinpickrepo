import Link from "next/link";
import { Button } from "@/components/ui/button";
import { addDays, shortDate } from "@/lib/marketplace/kitchen-orders";

/** Previous / next day links and a date field (plain GET form, works without JavaScript). */
export function DayPicker({ path, date }: { path: string; date: string }) {
  const link =
    "inline-flex min-h-11 items-center font-semibold text-brand underline-offset-4 hover:underline";
  return (
    // Arrows on one row and the date box under them on a phone; one row on wider screens (testing, 2026-12-24:
    // the next-day link wrapped onto its own line).
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-5 print:hidden">
      <div className="flex justify-between gap-5 sm:contents">
        <Link href={`${path}?date=${addDays(date, -1)}`} className={link}>
          ← {shortDate(addDays(date, -1))}
        </Link>
        <Link href={`${path}?date=${addDays(date, 1)}`} className={`${link} sm:order-last`}>
          {shortDate(addDays(date, 1))} →
        </Link>
      </div>
      <form method="get" action={path} className="flex items-end gap-2">
        <div className="space-y-1">
          <label htmlFor="day" className="block text-sm font-semibold">
            Day
          </label>
          <input
            id="day"
            name="date"
            type="date"
            defaultValue={date}
            className="min-h-11 rounded-xl border border-[#d4d2ce] bg-surface px-3"
          />
        </div>
        <Button type="submit" variant="secondary" className="min-h-11">
          Show
        </Button>
      </form>
    </div>
  );
}
