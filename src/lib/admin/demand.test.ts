import { describe, expect, it } from "vitest";
import { studentsInAreas } from "./demand";

const byPrefix = [
  { postal_prefix: "V3W", students: 10 },
  { postal_prefix: "V3S", students: 4 },
  { postal_prefix: "V6T", students: 7 },
];
const byCampus = [
  { campus: "sfu_surrey", students: 5 },
  { campus: "kpu_surrey", students: 3 },
  { campus: "ubc_vancouver", students: 9 },
  { campus: "other", students: 2 },
];

describe("studentsInAreas", () => {
  it("matches full postal prefixes", () => {
    expect(studentsInAreas(["V3W"], byPrefix, byCampus)).toBe(10);
  });

  it("matches shorter prefixes such as V3", () => {
    expect(studentsInAreas(["v3"], byPrefix, byCampus)).toBe(14);
  });

  it("matches city names to campus cities, case-insensitively", () => {
    expect(studentsInAreas([" surrey "], byPrefix, byCampus)).toBe(8);
  });

  it("adds prefix and city matches", () => {
    expect(studentsInAreas(["V6T", "Vancouver"], byPrefix, byCampus)).toBe(16);
  });

  it("returns 0 for unknown areas and never matches 'other'", () => {
    expect(studentsInAreas(["Kelowna", "X1A"], byPrefix, byCampus)).toBe(0);
  });
});
