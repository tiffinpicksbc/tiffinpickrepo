import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEMO_KITCHENS } from "./kitchens";
import { ALL_SAMPLE_PHOTOS, samplePhotos } from "./photos";

const MEAT = /chicken|salmon|fish|tandoori|tikka bowls/i;

describe("sample kitchen photos", () => {
  it("give every sample kitchen 3 or 4 different pictures, the same each time", () => {
    for (const k of DEMO_KITCHENS) {
      const photos = samplePhotos(k);
      expect(photos.length).toBeGreaterThanOrEqual(3);
      expect(photos.length).toBeLessThanOrEqual(4);
      expect(new Set(photos).size).toBe(photos.length);
      expect(samplePhotos(k)).toEqual(photos);
    }
  });

  it("never show meat or fish for a vegetarian kitchen", () => {
    const veg = DEMO_KITCHENS.filter((k) => !k.diets.includes("non_veg"));
    expect(veg.length).toBeGreaterThan(0);
    for (const k of veg) for (const p of samplePhotos(k)) expect(p.alt).not.toMatch(MEAT);
  });

  it("lead with a picture that suits the cuisine, and vary along a row", () => {
    const punjabi = DEMO_KITCHENS.filter((k) => k.cuisine === "Punjabi");
    const allowed = ["punjabi", "paneer-tikka", "tandoori", "thali"].map((n) => `/images/samples/${n}.webp`);
    for (const k of punjabi) expect(allowed).toContain(samplePhotos(k)[0].src);
    const leads = new Set(DEMO_KITCHENS.map((k) => samplePhotos(k)[0].src));
    expect(leads.size).toBeGreaterThanOrEqual(6);
  });

  it("all exist", () => {
    for (const p of ALL_SAMPLE_PHOTOS) expect(existsSync(`public${p.src}`), p.src).toBe(true);
  });
});
