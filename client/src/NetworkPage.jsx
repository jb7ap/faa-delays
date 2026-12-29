import { useMemo, useState } from "react";
import routeData from "./data/routes.json";
import DelayList from "./DelayList.jsx";
import { groupByAirport } from "./groupByAirport.js";
import { buildNetwork, matchesSeverity } from "./network.js";
import NetworkMap from "./NetworkMap.jsx";
import NetworkGraph, { NetworkLegend } from "./NetworkGraph.jsx";
import { useDelays } from "./useDelays.js";

export default function NetworkPage() {
  const [minSeverity, setMinSeverity] = useState("");
  const [layout, setLayout] = useState("map");
  const [selectedCode, setSelectedCode] = useState(null);
  const { data, error, loading } = useDelays();
  const network = useMemo(() => data && buildNetwork(groupByAirport(data.events), routeData), [data]);

  const shown = network?.nodes.filter((n) => matchesSeverity(n.severity, minSeverity)) ?? [];
  const selected = shown.find((n) => n.id === selectedCode);

  const toggle = (code) => setSelectedCode((current) => (current === code ? null : code));
  const View = layout === "map" ? NetworkMap : NetworkGraph;

  return (
    <>
      <div className="filters">
        <label>
          Minimum severity
          <select value={minSeverity} onChange={(e) => setMinSeverity(e.target.value)}>
            <option value="">All airports</option>
            <option value="minor">Minor (any delay)</option>
            <option value="moderate">Moderate</option>
            <option value="major">Major</option>
            <option value="severe">Severe</option>
          </select>
        </label>
        <label>
          Layout
          <select value={layout} onChange={(e) => setLayout(e.target.value)}>
            <option value="map">Map</option>
            <option value="force">Force-directed</option>
          </select>
        </label>
      </div>

      {error && <p role="alert">Could not load delays: {error}</p>}
      {loading && !data && <p>Loading…</p>}
      {network && (
        <>
          <p className="meta">
            {shown.length} {shown.length === 1 ? "airport" : "airports"} shown · FAA update: {data.updatedAt ?? "unknown"}
          </p>
          <NetworkLegend />
          <div className="network-layout">
            <View network={network} minSeverity={minSeverity} selected={selected?.id} onSelect={toggle} />
            <section className="network-details" aria-label="Selected airport" aria-live="polite">
              {!selected && <p>{shown.length ? "Select an airport to see its delays and all of its routes." : "No airports match this severity."}</p>}
              {selected?.events.length > 0 && <DelayList events={selected.events} />}
              {selected?.events.length === 0 && (
                <>
                  <h2>{selected.id}</h2>
                  <p className="airport-name">{selected.name}</p>
                  <p>No active delays.</p>
                </>
              )}
              {selected && <button type="button" onClick={() => setSelectedCode(null)}>Clear selection</button>}
            </section>
          </div>
          <p className="meta">
            Shows the 40 most-connected US and Canadian airports, plus Washington Dulles (IAD) and any airport with a delay. Until
            you select an airport, only delayed routes are drawn, leaving out those between major airports flown by a single airline. Planes point in the direction of flight. A route is colored by arrival delays, ground stops, and ground delays at its destination, or departure
            delays at its origin, whichever is worse; full closures count both ways, and partial closures don't count. The FAA doesn't report delays per route.
            Routes are from <a href="https://openflights.org/data">OpenFlights</a> (
            <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a>), last updated in 2017, so some may have changed.
          </p>
        </>
      )}
    </>
  );
}
