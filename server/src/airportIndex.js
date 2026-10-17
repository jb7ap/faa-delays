import { parse } from "csv-parse/sync";

const TYPE_RANK = { large_airport: 3, medium_airport: 2, small_airport: 1 };

/**
 * Turn the OurAirports CSV into { CODE: { code, name, city, country, lat, lon } }.
 * Codes are IATA codes first, then US FAA "local" codes. If two airports claim the same code,
 * the larger one wins.
 */
export function buildAirportIndex(csvText) {
  const rows = parse(csvText, { columns: true, skip_empty_lines: true });
  const candidates = [];

  for (const r of rows) {
    const rank = TYPE_RANK[r.type];
    if (!rank) continue; // skip heliports, closed airports, seaplane bases, etc.
    const lat = Number.parseFloat(r.latitude_deg); // not Number(): Number("") is 0
    const lon = Number.parseFloat(r.longitude_deg);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const codes = new Set();
    if (r.iata_code) codes.add(r.iata_code.toUpperCase());
    if (r.iso_country === "US" && /^[A-Z]{3}$/.test(r.local_code ?? "")) codes.add(r.local_code);
    for (const code of codes) {
      candidates.push({
        rank,
        code,
        name: r.name,
        city: r.municipality || null,
        country: r.iso_country || null,
        lat,
        lon,
      });
    }
  }

  candidates.sort((a, b) => b.rank - a.rank);
  const index = {};
  for (const { rank: _rank, code, ...airport } of candidates) {
    if (!index[code]) index[code] = { code, ...airport };
  }
  return index;
}

/** Look up an airport by code; returns null when unknown. */
export function createAirportLookup(index = {}) {
  return (code) => index[String(code ?? "").toUpperCase()] ?? null;
}