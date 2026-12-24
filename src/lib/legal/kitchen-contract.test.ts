import { describe, expect, it } from "vitest";
import { contractDraft, contractSchema, contractSections, signContractSchema } from "./kitchen-contract";

const terms = {
  commission_bps: 1500,
  payout_frequency: "weekly" as const,
  payout_weekday: 1,
  reserve_bps: 1000,
  new_kitchen_days: 30,
  first_payout_delay_days: 7,
  new_kitchen_daily_order_limit: 10,
};

describe("contractDraft", () => {
  it("names the kitchen, carries its own terms and every agreement section", () => {
    const { title, body } = contractDraft({ name: "Asha's Kitchen" }, terms);
    expect(title).toBe("Kitchen agreement: Asha's Kitchen");
    expect(body).toContain("and Asha's Kitchen");
    expect(body).toContain("- 15% commission on each order's food");
    expect(body).toContain("Up to 10 orders per delivery day during the first 30 days.");
    expect(body).toContain("Permits and food safety");
  });

  it("reads back as headed sections", () => {
    const sections = contractSections(contractDraft({ name: "K" }, terms).body);
    expect(sections[0]).toEqual({
      heading: null,
      lines: ['Between Tiffin Picks (tiffinpicks.ca) and K ("your kitchen").'],
      points: [],
    });
    expect(sections[1].heading).toBe("Your terms");
    expect(sections[1].points.length).toBeGreaterThan(2);
    expect(sections.at(-1)?.heading).toBe("Stopping");
  });
});

describe("contractSections", () => {
  it("keeps plain paragraphs as text", () => {
    expect(contractSections("One line.\nSecond line.\n\n\nHeading\n- a\n- b")).toEqual([
      { heading: null, lines: ["One line.", "Second line."], points: [] },
      { heading: "Heading", lines: [], points: ["a", "b"] },
    ]);
  });
});

describe("schemas", () => {
  const vendorId = "00000000-0000-4000-8000-000000000001";
  it("needs a title and enough text", () => {
    expect(contractSchema.safeParse({ vendorId, title: "", body: "x".repeat(60) }).success).toBe(false);
    expect(contractSchema.safeParse({ vendorId, title: "T", body: "short" }).success).toBe(false);
    expect(contractSchema.parse({ vendorId, id: "", title: " T ", body: "x".repeat(60) })).toMatchObject({
      id: undefined,
      title: "T",
    });
  });
  it("signing needs a name and the tick", () => {
    expect(signContractSchema.safeParse({ id: vendorId, name: "A", agree: "on" }).success).toBe(false);
    expect(signContractSchema.safeParse({ id: vendorId, name: "Asha Rao" }).success).toBe(false);
    expect(signContractSchema.safeParse({ id: vendorId, name: "Asha Rao", agree: "on" }).success).toBe(true);
  });
});
