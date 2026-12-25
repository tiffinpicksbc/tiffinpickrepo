import { describe, expect, it } from "vitest";
import { CITIES } from "./cities";
import { CITY_CENTRES, nearestCity } from "./city-centres";

describe("nearestCity", () => {
  it("has a centre for every service city", () => {
    expect(Object.keys(CITY_CENTRES).sort()).toEqual(CITIES.map((c) => c.value).sort());
  });

  it("finds the city for well-known places", () => {
    expect(nearestCity(49.1913, -122.849)).toBe("surrey"); // Surrey Central
    expect(nearestCity(49.2827, -123.1207)).toBe("vancouver"); // Downtown Vancouver
    expect(nearestCity(49.2664, -123.2522)).toBe("ubc_uel"); // UBC campus
    expect(nearestCity(49.0479, -122.2851)).toBe("abbotsford");
    expect(nearestCity(49.1328, -122.8456)).toBe("surrey"); // Newton
    expect(nearestCity(49.0896, -123.0826)).toBe("delta"); // Ladner
    expect(nearestCity(49.1659, -123.1366)).toBe("richmond");
    expect(nearestCity(49.2276, -123.0076)).toBe("burnaby"); // Metrotown
  });

  it("knows cities admins added, from their map centre", () => {
    const agassiz = 49.2331,
      agassizLng = -121.7678;
    expect(nearestCity(agassiz, agassizLng)).toBe("kent"); // without it, the nearest built-in city
    expect(nearestCity(agassiz + 0.001, agassizLng, { agassiz: [agassiz, agassizLng] })).toBe("agassiz");
    expect(nearestCity(49.1913, -122.849, { agassiz: [agassiz, agassizLng] })).toBe("surrey");
  });

  it("returns null outside the area we serve", () => {
    expect(nearestCity(43.6532, -79.3832)).toBeNull(); // Toronto
    expect(nearestCity(48.4284, -123.3656)).toBeNull(); // Victoria
  });
});
