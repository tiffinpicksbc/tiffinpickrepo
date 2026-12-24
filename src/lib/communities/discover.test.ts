import { describe, expect, it } from "vitest";
import { cleanTitle, communityFromResult, communityQueries, nextPlaces, SEARCH_PLACES } from "./discover";

const ubc = SEARCH_PLACES.find((p) => p.key === "ubc_vancouver")!;

describe("finding communities", () => {
  it("searches for student groups at a place", () => {
    expect(communityQueries("SFU Surrey")).toEqual([
      "SFU Surrey Indian students association",
      "SFU Surrey international students Facebook group",
    ]);
  });

  it("cleans page titles", () => {
    expect(cleanTitle("UBC Indian Students' Association | Facebook")).toBe(
      "UBC Indian Students' Association",
    );
    expect(cleanTitle("SFU Punjabi Club (@sfupunjabi) • Instagram photos")).toBe("SFU Punjabi Club");
  });

  it("keeps groups, clubs and campus pages about our customers", () => {
    expect(
      communityFromResult(
        {
          url: "https://www.facebook.com/groups/123456/?ref=share",
          title: "Indian Students in Vancouver | Facebook",
        },
        ubc,
      ),
    ).toEqual({
      name: "Indian Students in Vancouver",
      kind: "facebook_group",
      link: "https://facebook.com/groups/123456",
      city: "ubc_uel",
      campus: "UBC Vancouver",
    });
    expect(
      communityFromResult(
        { url: "https://m.facebook.com/groups/abc", title: "Rooms for rent near UBC - Indian students" },
        ubc,
      )?.kind,
    ).toBe("housing_group");
    expect(
      communityFromResult(
        { url: "https://www.instagram.com/ubc.isa/", title: "UBC Indian Students (@ubc.isa)" },
        ubc,
      )?.link,
    ).toBe("https://instagram.com/ubc.isa");
    expect(communityFromResult({ url: "https://amsclubs.ca/x", title: "x" }, ubc)).toBeNull();
    expect(
      communityFromResult({ url: "https://ams.ubc.ca/clubs/punjabi", title: "Punjabi Students Club" }, ubc)
        ?.kind,
    ).toBe("student_group");
  });

  it("skips pages that aren't groups or aren't about our customers", () => {
    expect(
      communityFromResult({ url: "https://www.facebook.com/somebody", title: "Indian food" }, ubc),
    ).toBeNull();
    expect(
      communityFromResult({ url: "https://www.facebook.com/groups/1", title: "Vancouver cyclists" }, ubc),
    ).toBeNull();
    expect(
      communityFromResult({ url: "https://www.instagram.com/p/xyz/", title: "Indian students" }, ubc),
    ).toBeNull();
    expect(
      communityFromResult({ url: "https://news.example.com/a", title: "Indian students arrive" }, ubc),
    ).toBeNull();
    expect(communityFromResult({ url: "not a url", title: "Indian students" }, ubc)).toBeNull();
  });

  it("searches places never searched first, then the oldest", () => {
    const last = new Map(
      SEARCH_PLACES.map((p, i) => [p.label, `2026-12-${String(10 + (i % 15)).padStart(2, "0")}`]),
    );
    last.delete("SFU Surrey");
    const picked = nextPlaces(last, 2);
    expect(picked[0].label).toBe("SFU Surrey");
    expect(picked).toHaveLength(2);
  });
});
