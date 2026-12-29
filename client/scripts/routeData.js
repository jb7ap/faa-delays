const COUNTRIES = new Set(["US", "CA", "PR", "VI", "GU"]);

/**
 * Turn OpenFlights routes.dat into { hubs, routes }.
 * routes: [from, to, airlineCount], one entry per direction flown.
 * hubs: the airports with the most routes flown by two or more airlines, most connected first,
 *   then any `extraHubs` that didn't make the cut.
 * Codeshares, connecting flights, and airports outside the US and Canada are skipped.
 */
export function buildRouteData(text, airports, hubCount = 40, extraHubs = []) {
  const airlinesByPair = new Map();
  for (const line of text.split("\n")) {
    const [airline, , from, , to, , codeshare, stops] = line.trim().split(",");
    if (codeshare === "Y" || stops !== "0" || from === to) continue;
    if (!COUNTRIES.has(airports[from]?.country) || !COUNTRIES.has(airports[to]?.country)) continue;
    const pair = `${from}-${to}`;
    if (!airlinesByPair.has(pair)) airlinesByPair.set(pair, new Set());
    airlinesByPair.get(pair).add(airline);
  }

  const routes = [...airlinesByPair].map(([pair, airlines]) => [...pair.split("-"), airlines.size]);
  routes.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));

  const degree = new Map();
  for (const [a, b, airlines] of routes) if (airlines >= 2) for (const code of [a, b]) degree.set(code, (degree.get(code) ?? 0) + 1);
  const ranked = [...degree]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, hubCount)
    .map(([code]) => code);
  const hubs = [...new Set([...ranked, ...extraHubs])].map((code) => ({ code, name: airports[code].name, lat: airports[code].lat, lon: airports[code].lon }));
  return { hubs, routes };
}
