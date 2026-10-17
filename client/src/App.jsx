import { useState } from "react";
import DelayList from "./DelayList.jsx";
import { useDelays } from "./useDelays.js";
import DelayMap from "./DelayMap.jsx";
import { groupByAirport } from "./groupByAirport.js";

export default function App() {
  const [type, setType] = useState("");
  const [minSeverity, setMinSeverity] = useState("");
  const { data, error, loading } = useDelays({ type, minSeverity });

  return (
    <main>
      <h1>FAA Airport Delays</h1>

      <div className="filters">
        <label>
          Type
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All</option>
            <option value="ground_stop">Ground stop</option>
            <option value="ground_delay">Ground delay</option>
            <option value="delay">Arrival/departure delay</option>
            <option value="closure">Closure</option>
          </select>
        </label>
        <label>
          Minimum severity
          <select value={minSeverity} onChange={(e) => setMinSeverity(e.target.value)}>
            <option value="">Any</option>
            <option value="moderate">Moderate</option>
            <option value="major">Major</option>
            <option value="severe">Severe</option>
          </select>
        </label>
      </div>

      {error && <p role="alert">Could not load delays: {error}</p>}
      {loading && !data && <p>Loading…</p>}
      {data && (
        <>
          <p className="meta">
            {data.count} active · FAA update: {data.updatedAt ?? "unknown"}
          </p>
          <DelayMap groups={groupByAirport(data.events)} />
          <DelayList events={data.events} />
        </>
      )}
    </main>
  );
}