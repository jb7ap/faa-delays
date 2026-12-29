// Usage: node scripts/buildRoutes.js path/to/routes.dat
// Source: OpenFlights (Open Database License) https://openflights.org/data
//   https://raw.githubusercontent.com/jpatokal/openflights/master/data/routes.dat
import { readFileSync, writeFileSync } from "node:fs";
import { buildRouteData } from "./routeData.js";

const HUB_COUNT = 40;
const EXTRA_HUBS = ["IAD"]; // always shown, whatever their rank

const [, , routesPath] = process.argv;
if (!routesPath) {
  console.error("Usage: node scripts/buildRoutes.js path/to/routes.dat");
  process.exit(1);
}

const airports = JSON.parse(readFileSync(new URL("../../server/data/airports.json", import.meta.url), "utf8"));
const data = buildRouteData(readFileSync(routesPath, "utf8"), airports, HUB_COUNT, EXTRA_HUBS);
writeFileSync(new URL("../src/data/routes.json", import.meta.url), JSON.stringify(data));
console.log(`Wrote ${data.hubs.length} hubs and ${data.routes.length} routes`);
