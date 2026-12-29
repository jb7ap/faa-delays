import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isPartialClosure, parseDurationMinutes, parseFaaXml, severityFor, summarizeClosure } from "../src/parseFaaXml.js";

const xml = readFileSync(new URL("./fixtures/real-sample.xml", import.meta.url), "utf8");

describe("parseDurationMinutes", () => {
  it("parses minutes, hours, and both", () => {
    expect(parseDurationMinutes("44 minutes")).toBe(44);
    expect(parseDurationMinutes("1 hour")).toBe(60);
    expect(parseDurationMinutes("1 hour and 34 minutes")).toBe(94);
    expect(parseDurationMinutes("8 hours and 10 minutes")).toBe(490);
  });

  it("returns null for junk", () => {
    expect(parseDurationMinutes("soon")).toBeNull();
    expect(parseDurationMinutes(undefined)).toBeNull();
  });
});

describe("severityFor", () => {
  it("ranks by minutes", () => {
    expect(severityFor("delay", 15)).toBe("minor");
    expect(severityFor("delay", 45)).toBe("moderate");
    expect(severityFor("ground_delay", 94)).toBe("major");
    expect(severityFor("delay", null)).toBe("minor");
  });

  it("treats ground stops and closures as severe", () => {
    expect(severityFor("ground_stop")).toBe("severe");
    expect(severityFor("closure")).toBe("severe");
  });
});

describe("isPartialClosure", () => {
  it("detects general-aviation and daily closures", () => {
    expect(isPartialClosure("!LAX AD AP CLSD TO NON SKED TRANSIENT GA ACFT")).toBe(true);
    expect(isPartialClosure("!SNA AD AP CLSD DLY 0630-1315")).toBe(true);
  });

  it("detects closures to specific aircraft", () => {
    expect(isPartialClosure("!HNL 11/428 HNL AD AP CLSD TO F-35 VTOL 2611261248-2712291800")).toBe(true);
    expect(isPartialClosure("!HNL 11/427 HNL AD AP CLSD TO V-22 VTOL 2611261248-2712291800")).toBe(true);
  });

  it("treats a plain closure as full", () => {
    expect(isPartialClosure("!XYZ 10/001 XYZ AD AP CLSD")).toBe(false);
    expect(isPartialClosure("!XYZ 10/001 XYZ AD AP CLSD 2610011633-2701010800")).toBe(false);
    expect(isPartialClosure("!XYZ 10/001 XYZ AD AP CLSD TO ALL ACFT")).toBe(false);
  });
});

describe("parseFaaXml (real FAA snapshot)", () => {
  const { updatedAt, events } = parseFaaXml(xml);
  const find = (code, type) => events.find((e) => e.airportCode === code && e.type === type);

  it("reads the update time", () => {
    expect(updatedAt).toBe("Fri Oct 16 21:09:55 2026 GMT");
  });

  it("finds every event", () => {
    expect(events).toHaveLength(18);
  });

  it("parses ground stops", () => {
    expect(find("PHL", "ground_stop")).toMatchObject({ reason: "thunderstorms", endTime: "6:00 pm EDT", severity: "severe" });
  });

  it("parses ground delays and grades them by average", () => {
    expect(find("BOS", "ground_delay")).toMatchObject({ avgMinutes: 101, maxMinutes: 490, severity: "major" });
    expect(find("DCA", "ground_delay")).toMatchObject({ avgMinutes: 44, severity: "moderate" });
  });

  it("parses arrival/departure delays", () => {
    expect(find("EWR", "delay")).toMatchObject({
      direction: "Departure",
      minMinutes: 16,
      maxMinutes: 30,
      trend: "Increasing",
      reason: "TM Initiatives:SWAP:WX",
    });
  });

  it("flags partial closures as minor", () => {
    const closures = events.filter((e) => e.type === "closure");
    expect(closures).toHaveLength(3);
    for (const c of closures) expect(c).toMatchObject({ partial: true, severity: "minor" });
  });

  it("keeps multiple events for the same airport", () => {
    expect(events.filter((e) => e.airportCode === "PHL")).toHaveLength(2);
  });

  it("rejects non-FAA documents", () => {
    expect(() => parseFaaXml("<html></html>")).toThrow(/FAA/);
  });

  describe("summarizeClosure", () => {
    it("strips the NOTAM header, date range, and phone numbers", () => {
      expect(
        summarizeClosure("!SAN 10/004 SAN AD AP CLSD TO NON SKED TRANSIENT GA ACFT EXC PPR 619-298-7704 2610011633-2701010800"),
      ).toBe("CLSD TO NON SKED TRANSIENT GA ACFT EXC PPR");
    });
  
    it("removes numeric character references", () => {
      expect(summarizeClosure("!JAC 10/141 JAC AD AP CLSD EXC 1HR &#xd;PPR 2610170354-2610171200")).toBe("CLSD EXC 1HR PPR");
    });
  
    it("keeps the daily window", () => {
      expect(summarizeClosure("!SNA 10/016 SNA AD AP CLSD DLY 0630-1315 2610130630-2610171315")).toBe("CLSD DLY 0630-1315");
    });
  
    it("leaves unexpected text alone", () => {
      expect(summarizeClosure("something unexpected")).toBe("something unexpected");
    });
  });
});