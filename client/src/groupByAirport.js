const RANK = { minor: 0, moderate: 1, major: 2, severe: 3 };

/**
 * Group events by airport. Each group carries its worst severity.
 * Groups are sorted worst-first, then by airport code; events inside a group are sorted worst-first.
 */
export function groupByAirport(events) {
  const byCode = new Map();
  for (const e of events) {
    const group = byCode.get(e.airportCode) ?? { airportCode: e.airportCode, airport: null, severity: "minor", events: [] };
    group.airport ??= e.airport ?? null;
    group.events.push(e);
    if (RANK[e.severity] > RANK[group.severity]) group.severity = e.severity;
    byCode.set(e.airportCode, group);
  }
  const groups = [...byCode.values()];
  for (const g of groups) g.events.sort((a, b) => RANK[b.severity] - RANK[a.severity]);
  return groups.sort((a, b) => RANK[b.severity] - RANK[a.severity] || a.airportCode.localeCompare(b.airportCode));
}