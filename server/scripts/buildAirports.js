// Usage: node scripts/buildAirports.js path/to/airports.csv [out.json]
// Source: OurAirports (public domain) https://davidmegginson.github.io/ourairports-data/airports.csv
import { readFileSync, writeFileSync } from "node:fs";
import { buildAirportIndex } from "../src/airportIndex.js";

const [, , csvPath, outPath = new URL("../data/airports.json", import.meta.url).pathname] = process.argv;
if (!csvPath) {
  console.error("Usage: node scripts/buildAirports.js path/to/airports.csv [out.json]");
  process.exit(1);
}

const index = buildAirportIndex(readFileSync(csvPath, "utf8"));
writeFileSync(outPath, JSON.stringify(index));
console.log(`Wrote ${Object.keys(index).length} airport codes to ${outPath}`);