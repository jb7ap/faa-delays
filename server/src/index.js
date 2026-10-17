import { existsSync, readFileSync } from "node:fs";
import { createAirportLookup } from "./airportIndex.js";
import { createApp } from "./app.js";
import { createMemoryStore } from "./memoryStore.js";
import { startPoller } from "./poller.js";

const airportsPath = new URL("../data/airports.json", import.meta.url);
let airportIndex = {};
if (existsSync(airportsPath)) {
  airportIndex = JSON.parse(readFileSync(airportsPath, "utf8"));
} else {
  console.warn("No data/airports.json found. Run: node scripts/buildAirports.js <airports.csv>");
}

const store = createMemoryStore();
const app = createApp({ store, lookupAirport: createAirportLookup(airportIndex) });
const port = Number(process.env.PORT ?? 3001);

app.listen(port, () => console.log(`API listening on :${port}`));
startPoller({ store, intervalMs: Number(process.env.POLL_MS ?? 60_000) });