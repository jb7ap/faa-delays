import { readFileSync } from "node:fs";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createMemoryStore } from "../src/memoryStore.js";
import { parseFaaXml } from "../src/parseFaaXml.js";
import { pollOnce } from "../src/poller.js";

const xml = readFileSync(new URL("./fixtures/real-sample.xml", import.meta.url), "utf8");

describe("API", () => {
  let app;
  beforeEach(async () => {
    const store = createMemoryStore();
    await store.saveSnapshot(parseFaaXml(xml));
    app = createApp({ store });
  });

  it("reports health", async () => {
    await request(app).get("/api/health").expect(200, { ok: true });
  });

  it("lists all delays", async () => {
    const res = await request(app).get("/api/delays").expect(200);
    expect(res.body.count).toBe(18);
    expect(res.body.updatedAt).toBe("Fri Oct 16 21:09:55 2026 GMT");
  });

  it("filters by type", async () => {
    const res = await request(app).get("/api/delays?type=closure").expect(200);
    expect(res.body.events.map((e) => e.airportCode).sort()).toEqual(["LAX", "SAN", "SNA"]);
  });

  it("filters by minimum severity", async () => {
    const res = await request(app).get("/api/delays?minSeverity=major").expect(200);
    expect(res.body.events.every((e) => ["major", "severe"].includes(e.severity))).toBe(true);
    expect(res.body.events.some((e) => e.airportCode === "DCA" && e.type === "ground_delay")).toBe(false);
  });

  it("combines filters", async () => {
    const res = await request(app).get("/api/delays?type=ground_stop&minSeverity=severe").expect(200);
    expect(res.body.events.map((e) => e.airportCode).sort()).toEqual(["PHL", "TEB"]);
  });

  it("rejects bad query values", async () => {
    await request(app).get("/api/delays?type=nope").expect(400);
    await request(app).get("/api/delays?minSeverity=nope").expect(400);
  });

  it("adds airport details to each event when the code is known", async () => {
    const store = createMemoryStore();
    await store.saveSnapshot(parseFaaXml(xml));
    const known = { PHL: { code: "PHL", name: "Philadelphia International Airport", lat: 39.87, lon: -75.24 } };
    const withLookup = createApp({ store, lookupAirport: (code) => known[code] ?? null });

    const res = await request(withLookup).get("/api/delays?type=ground_stop").expect(200);
    const phl = res.body.events.find((e) => e.airportCode === "PHL");
    const teb = res.body.events.find((e) => e.airportCode === "TEB");
    expect(phl.airport.name).toMatch(/Philadelphia/);
    expect(teb.airport).toBeNull();
  });

  it("returns airport history and validates codes", async () => {
    const ok = await request(app).get("/api/airports/phl/history").expect(200);
    expect(ok.body.code).toBe("PHL");
    expect(ok.body.history).toHaveLength(2);
    await request(app).get("/api/airports/!!/history").expect(400);
  });
});

describe("poller", () => {
  it("saves a parsed snapshot", async () => {
    const store = createMemoryStore();
    const fetchImpl = async () => ({ ok: true, status: 200, text: async () => xml });
    const snap = await pollOnce({ store, fetchImpl });
    expect(snap.events).toHaveLength(18);
    expect((await store.getCurrent()).events).toHaveLength(18);
  });

  it("throws on a non-OK response (fetch does not reject on 5xx)", async () => {
    const store = createMemoryStore();
    const fetchImpl = async () => ({ ok: false, status: 503, text: async () => "" });
    await expect(pollOnce({ store, fetchImpl })).rejects.toThrow(/503/);
  });

  it("leaves old data in place when a poll fails", async () => {
    const store = createMemoryStore();
    await store.saveSnapshot(parseFaaXml(xml));
    const fetchImpl = async () => ({ ok: false, status: 500, text: async () => "" });
    await expect(pollOnce({ store, fetchImpl })).rejects.toThrow();
    expect((await store.getCurrent()).events).toHaveLength(18);
  });
});