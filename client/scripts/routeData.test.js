import { describe, expect, it } from "vitest";
import { buildRouteData } from "./routeData.js";

const airport = (country) => ({ name: "x", country, lat: 1, lon: 2 });
const airports = { BOS: airport("US"), JFK: airport("US"), YUL: airport("CA"), LHR: airport("GB") };
const text = [
  "AA,1,BOS,1,JFK,2,,0,738",
  "AA,1,JFK,2,BOS,1,,0,738", // the return direction is its own route
  "DL,2,BOS,1,JFK,2,,0,738",
  "XX,3,BOS,1,JFK,2,Y,0,738", // codeshare
  "AC,4,YUL,3,BOS,1,,0,738",
  "BA,5,LHR,4,JFK,2,,0,777", // outside the US and Canada
  "AA,1,JFK,2,YUL,3,,1,738", // not nonstop
  "",
].join("\n");

describe("buildRouteData", () => {
  it("keeps each direction separate and counts distinct airlines", () => {
    expect(buildRouteData(text, airports).routes).toEqual([["BOS", "JFK", 2], ["JFK", "BOS", 1], ["YUL", "BOS", 1]]);
  });

  it("picks the most connected airports as hubs", () => {
    expect(buildRouteData(text, airports, 1).hubs).toEqual([{ code: "BOS", name: "x", lat: 1, lon: 2 }]);
  });

  it("adds extra hubs once, after the ranked ones", () => {
    const { hubs } = buildRouteData(text, airports, 1, ["BOS", "YUL"]);
    expect(hubs.map((h) => h.code)).toEqual(["BOS", "YUL"]);
  });
});
