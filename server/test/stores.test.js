import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createMemoryStore } from "../src/memoryStore.js";
import { parseFaaXml } from "../src/parseFaaXml.js";
import { createPostgresStore } from "../src/postgresStore.js";

const xml = readFileSync(new URL("./fixtures/real-sample.xml", import.meta.url), "utf8");
const DB = process.env.TEST_DATABASE_URL;

const T0 = Date.parse("2026-10-16T12:00:00Z");
const at = (minutes) => new Date(T0 + minutes * 60_000).toISOString();
let minutes;
const now = () => new Date(T0 + minutes * 60_000);

const delay = (over = {}) => ({ airportCode: "JFK", type: "delay", direction: "Departure", reason: "wind", severity: "minor", maxMinutes: 20, ...over });
const closure = (over = {}) => ({ airportCode: "JFK", type: "closure", reason: "CLSD", rawReason: "!JFK CLSD", severity: "severe", ...over });

/** Behavior every store must share. */
function storeContract(open) {
  let store;
  const poll = async (minute, events) => {
    minutes = minute;
    await store.saveSnapshot({ updatedAt: `poll ${minute}`, events });
  };
  beforeEach(async () => { minutes = 0; store = await open(); });
  afterEach(() => store.close());

  it("starts empty", async () => {
    expect(await store.getCurrent()).toEqual({ updatedAt: null, events: [] });
    expect(await store.getHistory("JFK")).toEqual([]);
  });

  it("returns a real snapshot unchanged, and replaces it on the next poll", async () => {
    const snapshot = parseFaaXml(xml);
    await store.saveSnapshot(snapshot);
    expect(await store.getCurrent()).toEqual(snapshot);
    await poll(1, []);
    expect(await store.getCurrent()).toEqual({ updatedAt: "poll 1", events: [] });
  });

  it("keeps one entry for an ongoing event, with its worst severity and longest delay", async () => {
    await poll(0, [delay()]);
    await poll(1, [delay({ severity: "major", maxMinutes: 75, reason: "thunderstorms" })]);
    await poll(2, [delay({ severity: "moderate", maxMinutes: 40, reason: "volume" })]);
    expect(await store.getHistory("JFK")).toEqual([
      { type: "delay", direction: "Departure", reason: "volume", severity: "major", maxMinutes: 75, startedAt: at(0), lastSeenAt: at(2), endedAt: null },
    ]);
  });

  it("ends an event when it leaves the feed, and starts a new entry if it returns", async () => {
    await poll(0, [delay()]);
    await poll(1, [delay()]);
    await poll(2, []);
    await poll(3, [delay()]);
    const history = await store.getHistory("JFK");
    expect(history.map((h) => [h.startedAt, h.endedAt])).toEqual([[at(0), at(1)], [at(3), null]]);
  });

  it("separates directions, types, closures, and airports", async () => {
    await poll(0, [delay(), delay({ direction: "Arrival" }), closure(), closure({ rawReason: "!JFK other" }), delay({ airportCode: "LGA" })]);
    expect(await store.getHistory("JFK")).toHaveLength(4);
    expect(await store.getHistory("LGA")).toHaveLength(1);
  });

  it("merges the same event listed twice in one snapshot", async () => {
    await poll(0, [delay(), delay({ severity: "major", maxMinutes: 90 })]);
    await poll(1, [delay(), delay()]);
    const history = await store.getHistory("JFK");
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ severity: "major", maxMinutes: 90 });
  });

  it("after a long polling outage, splits delays but continues closures", async () => {
    await poll(0, [delay(), closure()]);
    await poll(600, [delay(), closure()]);
    const history = await store.getHistory("JFK");
    const spans = (type) => history.filter((h) => h.type === type).map((h) => [h.startedAt, h.endedAt]);
    expect(spans("delay")).toEqual([[at(0), at(0)], [at(600), null]]);
    expect(spans("closure")).toEqual([[at(0), null]]);
  });
}

describe("memory store", () => storeContract(async () => createMemoryStore({ now })));

describe.skipIf(!DB)("postgres store", () => {
  // Each run gets its own schema, so existing tables in the database are never touched.
  const schema = `test_${randomUUID().replaceAll("-", "")}`;
  let admin;
  const url = () => {
    const u = new URL(DB);
    u.searchParams.set("options", `-c search_path=${schema}`);
    return u.toString();
  };
  const open = () => createPostgresStore({ connectionString: url(), now });

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: DB });
    await admin.connect();
  });
  beforeEach(async () => {
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.query(`CREATE SCHEMA ${schema}`);
  });
  afterAll(async () => {
    await admin?.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin?.end();
  });

  storeContract(open);

  it("keeps data and continues open events across a restart", async () => {
    minutes = 0;
    const first = await open();
    await first.saveSnapshot({ updatedAt: "a", events: [delay()] });
    await first.close();

    minutes = 5;
    const second = await open();
    expect(await second.getCurrent()).toEqual({ updatedAt: "a", events: [delay()] });
    await second.saveSnapshot({ updatedAt: "b", events: [delay()] });
    const history = await second.getHistory("JFK");
    await second.close();
    expect(history.map((h) => [h.startedAt, h.lastSeenAt, h.endedAt])).toEqual([[at(0), at(5), null]]);
  });

  it("does not duplicate events when two servers save at once", async () => {
    minutes = 0;
    const stores = await Promise.all([open(), open()]);
    await Promise.all(stores.map((s) => s.saveSnapshot({ updatedAt: "a", events: [delay()] })));
    const history = await stores[0].getHistory("JFK");
    await Promise.all(stores.map((s) => s.close()));
    expect(history).toHaveLength(1);
  });

  it("saves nothing when part of a snapshot fails", async () => {
    minutes = 0;
    const store = await open();
    await store.saveSnapshot({ updatedAt: "good", events: [delay()] });
    await expect(store.saveSnapshot({ updatedAt: "bad", events: [closure(), closure({ airportCode: null })] })).rejects.toThrow();
    const [current, history] = [await store.getCurrent(), await store.getHistory("JFK")];
    await store.close();
    expect(current.updatedAt).toBe("good");
    expect(history).toHaveLength(1);
    expect(history[0].endedAt).toBeNull();
  });
});
