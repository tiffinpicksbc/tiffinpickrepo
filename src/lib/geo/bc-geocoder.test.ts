import { describe, expect, it } from "vitest";
import { centreFromGeocoder, geocoderUrl } from "./bc-geocoder";

const answer = (coordinates: unknown, matchPrecision: string, localityName: string) => ({
  features: [{ geometry: { coordinates }, properties: { matchPrecision, localityName } }],
});

describe("BC geocoder", () => {
  it("asks for the town in BC only", () => {
    expect(geocoderUrl("Agassiz")).toContain("addressString=Agassiz%2C+BC");
  });

  it("takes a town with the same name inside our area", () => {
    expect(centreFromGeocoder(answer([-121.7677778, 49.2330555], "LOCALITY", "Agassiz"), "Agassiz")).toEqual({
      lat: 49.2331,
      lng: -121.7678,
    });
    expect(
      centreFromGeocoder(answer([-122.3, 49.1], "LOCALITY", "Harrison Mills"), "harrison-mills"),
    ).not.toBeNull();
  });

  it("refuses streets, other names, far-away places and odd answers", () => {
    expect(centreFromGeocoder(answer([-121.7, 49.2], "STREET", "Agassiz"), "Agassiz")).toBeNull();
    expect(centreFromGeocoder(answer([-129.2, 53.4], "LOCALITY", "Hartley Bay"), "Nowhereville")).toBeNull();
    expect(centreFromGeocoder(answer([-120.3, 50.7], "LOCALITY", "Kamloops"), "Kamloops")).toBeNull();
    for (const odd of [null, {}, { features: [] }, answer("x", "LOCALITY", "Agassiz")]) {
      expect(centreFromGeocoder(odd, "Agassiz")).toBeNull();
    }
  });
});
