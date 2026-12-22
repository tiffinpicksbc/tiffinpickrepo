import { describe, expect, it } from "vitest";
import {
  detectDocumentType,
  documentReviewSchema,
  documentSchema,
  kitchenDecisionSchema,
  kitchenDetailsSchema,
  todayInVancouver,
} from "./kitchen";

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));

describe("kitchen details", () => {
  it("normalise the phone and require a service city", () => {
    expect(
      kitchenDetailsSchema.parse({
        businessName: " Asha's Kitchen ",
        city: "surrey",
        phone: "(604) 555-0101",
        about: "",
      }),
    ).toEqual({
      businessName: "Asha's Kitchen",
      city: "surrey",
      phone: "+16045550101",
      about: undefined,
    });
    expect(kitchenDetailsSchema.safeParse({ businessName: "A", city: "seattle", phone: "12" }).success).toBe(
      false,
    );
  });
});

describe("documents", () => {
  it("need an expiry date for a health permit, and no past dates", () => {
    expect(documentSchema.safeParse({ kind: "health_permit", expiresOn: "" }).success).toBe(false);
    expect(documentSchema.safeParse({ kind: "health_permit", expiresOn: "2020-01-01" }).success).toBe(false);
    expect(documentSchema.parse({ kind: "health_permit", expiresOn: "2099-12-31" })).toEqual({
      kind: "health_permit",
      expiresOn: "2099-12-31",
    });
    expect(documentSchema.parse({ kind: "foodsafe", expiresOn: "" })).toEqual({
      kind: "foodsafe",
      expiresOn: null,
    });
  });

  it("use the Vancouver date", () => {
    // 06:00 UTC on 1 January is still 31 December in Vancouver.
    expect(todayInVancouver(new Date("2027-01-01T06:00:00Z"))).toBe("2026-12-31");
  });

  it("are recognised by their contents, not their names", () => {
    expect(detectDocumentType(bytes("%PDF-1.7"))?.ext).toBe("pdf");
    expect(detectDocumentType(bytes([0xff, 0xd8, 0xff, 0xe0]))?.ext).toBe("jpg");
    expect(detectDocumentType(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.ext).toBe("png");
    expect(detectDocumentType(bytes("RIFF", [0, 0, 0, 0], "WEBP"))?.ext).toBe("webp");
    expect(detectDocumentType(bytes([0, 0, 0, 0x18], "ftypheic"))?.ext).toBe("heic");
    expect(detectDocumentType(bytes("<html>"))).toBeNull();
    expect(detectDocumentType(bytes("MZ"))).toBeNull();
    expect(detectDocumentType(new Uint8Array())).toBeNull();
  });
});

describe("admin decisions", () => {
  const id = "6a1f6f0e-2a1b-4c3d-8e9f-0a1b2c3d4e5f";
  it("need a note when sending something back", () => {
    expect(
      documentReviewSchema.safeParse({ documentId: id, decision: "rejected", expiresOn: "", note: "" })
        .success,
    ).toBe(false);
    expect(
      documentReviewSchema.safeParse({
        documentId: id,
        decision: "accepted",
        expiresOn: "2027-01-01",
        note: "",
      }).success,
    ).toBe(true);
    expect(kitchenDecisionSchema.safeParse({ vendorId: id, decision: "suspended", note: "" }).success).toBe(
      false,
    );
    expect(kitchenDecisionSchema.safeParse({ vendorId: id, decision: "approved", note: "" }).success).toBe(
      true,
    );
  });
});
