import { describe, expect, it } from "vitest";
import { affects, buildNetwork, createLayout, edgeShape, HEIGHT, matchesSeverity, visibleLinks, WIDTH } from "./network.js";

const hub = (code) => ({ code, name: `${code} Airport`, lat: 40, lon: -90 });
const data = {
  hubs: [hub("AAA"), hub("BBB"), hub("CCC")],
  routes: [["AAA", "BBB", 2], ["AAA", "CCC", 1], ["AAA", "SML", 1], ["BBB", "CCC", 3], ["BBB", "OFF", 5]],
};
const group = (airportCode, severity, airport = null) => ({ airportCode, severity, airport, events: [{ airportCode, severity, type: "closure" }] });

describe("buildNetwork", () => {
  it("shows hubs without delays, and marks single-airline routes between them as minor", () => {
    const { nodes, links } = buildNetwork([], data);
    expect(nodes.map((n) => [n.id, n.severity])).toEqual([["AAA", null], ["BBB", null], ["CCC", null]]);
    expect(links.map((l) => [l.id, l.severity, l.minor])).toEqual([["AAA-BBB", null, false], ["AAA-CCC", null, true], ["BBB-CCC", null, false]]);
  });

  it("adds delayed airports that aren't hubs, with all their routes", () => {
    const { nodes, links } = buildNetwork([group("SML", "major")], data);
    expect(nodes.find((n) => n.id === "SML")).toMatchObject({ severity: "major", name: null });
    expect(links.find((l) => l.id === "AAA-SML")).toMatchObject({ severity: "major", minor: false });
  });

  it("gives a route the worse severity of its airports, and draws the worst last", () => {
    const { links } = buildNetwork([group("AAA", "minor"), group("BBB", "severe")], data);
    expect(links.find((l) => l.id === "AAA-BBB").severity).toBe("severe");
    expect(links.at(-1).severity).toBe("severe");
  });
});

describe("directed routes", () => {
  const twoWay = { hubs: [hub("AAA"), hub("BBB")], routes: [["AAA", "BBB", 2], ["BBB", "AAA", 2]] };
  const severities = (event) => {
    const events = [{ airportCode: "BBB", severity: "major", ...event }];
    const { links } = buildNetwork([{ airportCode: "BBB", severity: "major", airport: null, events }], twoWay);
    return Object.fromEntries(links.map((l) => [l.id, l.severity]));
  };

  it("colors only the direction an event affects", () => {
    const inbound = { "AAA-BBB": "major", "BBB-AAA": null };
    expect(severities({ type: "ground_stop" })).toEqual(inbound);
    expect(severities({ type: "ground_delay" })).toEqual(inbound);
    expect(severities({ type: "delay", direction: "Arrival" })).toEqual(inbound);
    expect(severities({ type: "delay", direction: "Departure" })).toEqual({ "AAA-BBB": null, "BBB-AAA": "major" });
    expect(severities({ type: "closure" })).toEqual({ "AAA-BBB": "major", "BBB-AAA": "major" });
  });

  it("doesn't color routes for partial closures", () => {
    expect(severities({ type: "closure", partial: true })).toEqual({ "AAA-BBB": null, "BBB-AAA": null });
  });

  it("treats a delay with no direction as affecting both", () => {
    expect(affects({ type: "delay", direction: null })).toEqual({ arrivals: true, departures: true });
  });

  it("puts a plane mid-route facing the destination, and bows opposite directions apart", () => {
    const [a, b] = [{ x: 0, y: 0 }, { x: 200, y: 0 }];
    const there = edgeShape(a, b);
    const back = edgeShape(b, a);
    const nose = there.plane[0];
    expect(nose.x).toBeCloseTo(107.5);
    expect(Math.max(...there.plane.map((p) => p.x))).toBe(nose.x);
    expect(Math.min(...back.plane.map((p) => p.x))).toBe(back.plane[0].x);
    expect(Math.sign(there.curve[6].y)).toBe(-Math.sign(back.curve[6].y));
  });

  it("leaves the plane off routes too short to fit one", () => {
    expect(edgeShape({ x: 0, y: 0 }, { x: 12, y: 0 }).plane).toEqual([]);
  });
});

describe("visibleLinks", () => {
  const link = (source, target, severity) => ({ id: `${source}-${target}`, source, target, severity });
  const links = [link("A", "B", null), link("B", "A", "major"), link("B", "C", "minor"), link("C", "B", null)];
  const ids = (options) => visibleLinks(links, options).map((l) => l.id);

  it("shows only delayed routes until an airport is selected", () => {
    expect(ids()).toEqual(["B-A", "B-C"]);
    expect(ids({ minSeverity: "moderate" })).toEqual(["B-A"]);
  });

  it("shows minor routes only for the selected airport", () => {
    const minor = [{ ...link("A", "B", "major"), minor: true }];
    expect(visibleLinks(minor)).toEqual([]);
    expect(visibleLinks(minor, { selected: "B" })).toEqual(minor);
  });

  it("shows all of the selected airport's routes, and no others", () => {
    expect(ids({ selected: "A" })).toEqual(["A-B", "B-A"]);
    expect(ids({ selected: "A", minSeverity: "major" })).toEqual(["B-A"]);
  });
});

describe("matchesSeverity", () => {
  it("treats no filter as everything, and minor as any delay", () => {
    expect(matchesSeverity(null, "")).toBe(true);
    expect(matchesSeverity(null, "minor")).toBe(false);
    expect(matchesSeverity("major", "moderate")).toBe(true);
    expect(matchesSeverity("moderate", "major")).toBe(false);
  });
});

describe("createLayout", () => {
  it("keeps every airport apart and in bounds, even without a location", () => {
    const { nodes, links } = buildNetwork([group("SML", "major"), group("ZZZ", "minor")], data);
    const points = [...createLayout(nodes, links).points.values()];
    for (const [i, p] of points.entries()) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(WIDTH);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(HEIGHT);
      for (const q of points.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(30);
    }
  });
});
