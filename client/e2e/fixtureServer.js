// The real API, loaded with a saved FAA snapshot instead of polling the live feed.
import { readFileSync } from "node:fs";
import { createAirportLookup } from "../../server/src/airportIndex.js";
import { createApp } from "../../server/src/app.js";
import { createMemoryStore } from "../../server/src/memoryStore.js";
import { parseFaaXml } from "../../server/src/parseFaaXml.js";

const read = (path) => readFileSync(new URL(`../../server/${path}`, import.meta.url), "utf8");

const store = createMemoryStore();
await store.saveSnapshot(parseFaaXml(read("test/fixtures/real-sample.xml")));

const app = createApp({ store, lookupAirport: createAirportLookup(JSON.parse(read("data/airports.json"))) });
app.listen(Number(process.env.PORT));
