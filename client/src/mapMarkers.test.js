import { describe, expect, it } from "vitest";
import { markersFrom } from "./mapMarkers.js";

const group = (airportCode, severity, airport, n = 1) => ({ airportCode, severity, airport, events: Array(n).fill({}) });

describe("markersFrom", () => {
  it("makes a marker per airport with coordinates", () => {
    const { markers } = markersFrom([group("PHL", "severe", { name: "Philadelphia Intl", lat: 39.87, lon: -75.24 }, 2)]);
    expect(markers).toEqual([
      { code: "PHL", name: "Philadelphia Intl", position: [39.87, -75.24], color: "#d33", severity: "severe", eventCount: 2 },
    ]);
  });

  it("skips airports with no known location and reports them", () => {
    const { markers, unmapped } = markersFrom([group("ZZZ", "minor", null), group("PHL", "minor", { name: "P", lat: 1, lon: 2 })]);
    expect(markers.map((m) => m.code)).toEqual(["PHL"]);
    expect(unmapped).toEqual(["ZZZ"]);
  });

  it("skips airports with invalid coordinates", () => {
    const { markers, unmapped } = markersFrom([group("BAD", "minor", { name: "B", lat: null, lon: 2 })]);
    expect(markers).toEqual([]);
    expect(unmapped).toEqual(["BAD"]);
  });
});