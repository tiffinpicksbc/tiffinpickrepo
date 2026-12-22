import { describe, expect, it } from "vitest";
import { hideReviewSchema, reviewSchema } from "./reviews";

const ID = "6f1c1a52-9c2c-4c61-9b55-0d0f3f2b8a11";

describe("reviewSchema", () => {
  it("takes three ratings from 1 to 5 and an optional comment", () => {
    expect(
      reviewSchema.parse({ orderId: ID, taste: "5", portion: "3", onTime: "1", comment: "  Good  " }),
    ).toEqual({
      orderId: ID,
      taste: 5,
      portion: 3,
      onTime: 1,
      comment: "Good",
    });
  });

  it("asks for each missing or out-of-range rating by name", () => {
    const r = reviewSchema.safeParse({ orderId: ID, taste: "", portion: "6", onTime: "2.5", comment: "" });
    expect(r.success).toBe(false);
    const messages = r.error!.issues.map((i) => i.message);
    expect(messages).toEqual(
      expect.arrayContaining(["Please rate taste.", "Please rate portion.", "Please rate on time."]),
    );
  });

  it("limits the comment to 1,000 characters", () => {
    const r = reviewSchema.safeParse({
      orderId: ID,
      taste: 5,
      portion: 5,
      onTime: 5,
      comment: "x".repeat(1001),
    });
    expect(r.success).toBe(false);
  });
});

describe("hideReviewSchema", () => {
  it("turns the hidden flag into a boolean", () => {
    expect(hideReviewSchema.parse({ reviewId: ID, vendorId: ID, hidden: "false", reason: "" }).hidden).toBe(
      false,
    );
  });
});
