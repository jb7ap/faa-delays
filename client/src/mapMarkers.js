export const SEVERITY_COLORS = { minor: "#3a8", moderate: "#db3", major: "#e83", severe: "#d33" };

/** Turn airport groups into map markers. Groups without known coordinates are skipped. */
export function markersFrom(groups) {
  const markers = [];
  const unmapped = [];
  for (const g of groups) {
    const a = g.airport;
    if (!a || !Number.isFinite(a.lat) || !Number.isFinite(a.lon)) {
      unmapped.push(g.airportCode);
      continue;
    }
    markers.push({
      code: g.airportCode,
      name: a.name,
      position: [a.lat, a.lon],
      color: SEVERITY_COLORS[g.severity],
      severity: g.severity,
      eventCount: g.events.length,
    });
  }
  return { markers, unmapped };
}