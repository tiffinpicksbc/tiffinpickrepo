import { describe, expect, it } from "vitest";
import {
  DEFAULT_RULE_BOOK,
  RULE_BOOK_PLACEHOLDERS,
  renderRuleBook,
  type RuleBookValues,
} from "./kitchen-rule-book";

const values = Object.fromEntries(
  Object.keys(RULE_BOOK_PLACEHOLDERS).map((k) => [k, `<${k}>`]),
) as RuleBookValues;

describe("kitchen rule book", () => {
  it("fills in every placeholder the standard text uses", () => {
    const text = renderRuleBook(DEFAULT_RULE_BOOK, values);
    expect(text).not.toMatch(/\{[a-z_]+\}/);
    expect(text).toContain("<found_rate> for their first <found_months> months");
  });

  it("leaves other braces as written", () => {
    expect(renderRuleBook("Rate {own_rate}, note {not_a_setting}.", values)).toBe(
      "Rate <own_rate>, note {not_a_setting}.",
    );
  });
});
