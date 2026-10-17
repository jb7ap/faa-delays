import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildAirportIndex, createAirportLookup } from "../src/airportIndex.js";

const csv = readFileSync(new URL("./fixtures/airports-sample.csv", import.meta.url), "utf8");
const index = buildAirportIndex(csv);
const lookup = createAirportLookup(index);

describe("buildAirportIndex", () => {
  it("indexes airports by IATA code", () => {
    expect(index.PHL).toMatchObject({ name: "Philadelphia International Airport", city: "Philadelphia", country: "US" });
    expect(index.PHL.lat).toBeCloseTo(39.87, 2);
    expect(index.PHL.lon).toBeCloseTo(-75.24, 2);
  });

  it("includes non-US airports", () => {
    expect(index.YUL).toMatchObject({ country: "CA", city: "Montréal" });
  });

  it("falls back to US FAA local codes", () => {
    expect(index.XYZ.name).toBe("Smith, Jones & Sons Field"); // quoted comma parsed correctly
  });

  it("skips heliports and rows without coordinates", () => {
    expect(index["00A"]).toBeUndefined();
    expect(index.BAD).toBeUndefined();
  });

  it("keeps the first airport when two claim one code (larger wins, ties by file order)", () => {
    expect(index.XYZ.city).toBe("Memphis");
  });
});

describe("createAirportLookup", () => {
  it("is case-insensitive", () => {
    expect(lookup("phl")?.code).toBe("PHL");
  });

  it("returns null for unknown or missing codes", () => {
    expect(lookup("ZZZ")).toBeNull();
    expect(lookup(undefined)).toBeNull();
  });
});