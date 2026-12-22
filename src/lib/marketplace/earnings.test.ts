import { describe, expect, it } from "vitest";
import { BALANCE_KINDS, LEDGER_LABELS, ledgerLabel, scheduleLabel } from "./earnings";

describe("earnings wording", () => {
  it("labels every ledger kind, and a returned payout as such", () => {
    expect(Object.keys(LEDGER_LABELS)).toHaveLength(9);
    expect(ledgerLabel("payout", -500)).toBe("Payout to your bank");
    expect(ledgerLabel("payout", 500)).toBe("Payout returned by your bank");
  });

  it("matches the database: disputes are not in the balance", () => {
    expect(BALANCE_KINDS.has("dispute")).toBe(false);
    expect(BALANCE_KINDS.has("dispute_fee")).toBe(false);
    expect(BALANCE_KINDS.size).toBe(7);
  });

  it("describes payout schedules", () => {
    expect(scheduleLabel("weekly", 1)).toBe("every Monday");
    expect(scheduleLabel("biweekly", 5)).toBe("every second Friday");
    expect(scheduleLabel("monthly", 3)).toBe("once a month, on a Wednesday");
  });
});
