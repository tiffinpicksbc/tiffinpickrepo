import { describe, expect, it } from "vitest";
import { formatPhoneTyping } from "./phone-format";

describe("formatPhoneTyping", () => {
  it("formats as it is typed", () => {
    expect(formatPhoneTyping("604")).toBe("604");
    expect(formatPhoneTyping("6045")).toBe("604-5");
    expect(formatPhoneTyping("6045550123")).toBe("604-555-0123");
    expect(formatPhoneTyping("(604) 555.0123")).toBe("604-555-0123");
  });

  it("drops the country code and stops at 10 digits", () => {
    expect(formatPhoneTyping("+1 236 834 990399")).toBe("236-834-9903");
    expect(formatPhoneTyping("1-604-555-0123")).toBe("604-555-0123");
    expect(formatPhoneTyping("60455501239999")).toBe("604-555-0123");
  });
});
