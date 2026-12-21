import { describe, expect, it } from "vitest";
import { CITIES } from "./cities";
import { CITY_HEALTH_AUTHORITY, HEALTH_AUTHORITIES, healthAuthorityFor } from "./health-authorities";

describe("health authorities", () => {
  it("cover every service city exactly once", () => {
    expect(Object.keys(CITY_HEALTH_AUTHORITY).sort()).toEqual(CITIES.map((c) => c.value).sort());
  });

  it("send Vancouver and Richmond to VCH, and Surrey and Abbotsford to Fraser Health", () => {
    expect(healthAuthorityFor("vancouver")?.name).toBe("Vancouver Coastal Health");
    expect(healthAuthorityFor("richmond")?.name).toBe("Vancouver Coastal Health");
    expect(healthAuthorityFor("north_vancouver_district")?.name).toBe("Vancouver Coastal Health");
    expect(healthAuthorityFor("surrey")?.name).toBe("Fraser Health");
    expect(healthAuthorityFor("abbotsford")?.name).toBe("Fraser Health");
    expect(healthAuthorityFor("seattle")).toBeUndefined();
  });

  it("link only to the authorities' own sites over HTTPS", () => {
    for (const a of Object.values(HEALTH_AUTHORITIES)) {
      expect(a.permitsUrl).toMatch(/^https:\/\/www\.(fraserhealth|vch)\.ca\//);
    }
  });
});
