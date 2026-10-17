import { describe, expect, it } from "vitest";
import { groupByAirport } from "./groupByAirport.js";

const ev = (airportCode, type, severity) => ({ airportCode, type, severity });

describe("groupByAirport", () => {
  it("returns an empty list for no events", () => {
    expect(groupByAirport([])).toEqual([]);
  });

  it("groups events that share an airport", () => {
    const groups = groupByAirport([ev("PHL", "ground_stop", "severe"), ev("EWR", "delay", "moderate"), ev("PHL", "ground_delay", "moderate")]);
    expect(groups).toHaveLength(2);
    expect(groups.find((g) => g.airportCode === "PHL").events).toHaveLength(2);
  });

  it("uses the worst severity for the group", () => {
    const [group] = groupByAirport([ev("SAN", "closure", "minor"), ev("SAN", "ground_delay", "major")]);
    expect(group.severity).toBe("major");
  });

  it("sorts groups worst-first, then by airport code", () => {
    const groups = groupByAirport([ev("BOS", "delay", "moderate"), ev("AUS", "delay", "moderate"), ev("PHL", "ground_stop", "severe")]);
    expect(groups.map((g) => g.airportCode)).toEqual(["PHL", "AUS", "BOS"]);
  });

  it("sorts events inside a group worst-first", () => {
    const [group] = groupByAirport([ev("SAN", "closure", "minor"), ev("SAN", "ground_delay", "major")]);
    expect(group.events.map((e) => e.type)).toEqual(["ground_delay", "closure"]);
  });

  it("does not mutate the input", () => {
    const input = [ev("SAN", "closure", "minor"), ev("SAN", "ground_delay", "major")];
    const copy = structuredClone(input);
    groupByAirport(input);
    expect(input).toEqual(copy);
  });


describe("groupByAirport airport details", () => {
    it("carries airport details onto the group", () => {
      const airport = { name: "Philadelphia Intl", lat: 39.87, lon: -75.24 };
      const [group] = groupByAirport([{ airportCode: "PHL", type: "delay", severity: "minor", airport }]);
      expect(group.airport).toEqual(airport);
    });
  
    it("uses null when the airport is unknown", () => {
      const [group] = groupByAirport([{ airportCode: "ZZZ", type: "delay", severity: "minor", airport: null }]);
      expect(group.airport).toBeNull();
    });
  });
});