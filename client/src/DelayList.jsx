const TYPE_LABELS = { ground_stop: "Ground stop", ground_delay: "Ground delay", delay: "Delay", closure: "Closure" };

function detail(e) {
  if (e.type === "ground_delay") return `avg ${e.avgMinutes ?? "?"} min, max ${e.maxMinutes ?? "?"} min`;
  if (e.type === "delay") return `${e.minMinutes ?? "?"}–${e.maxMinutes ?? "?"} min${e.trend ? `, ${e.trend.toLowerCase()}` : ""}`;
  if (e.type === "ground_stop") return e.endTime ? `until ${e.endTime}` : "";
  return e.partial ? "partial closure" : e.reopen ? `reopens ${e.reopen}` : "";
}

export default function DelayList({ events }) {
  if (events.length === 0) return <p>No delays match these filters.</p>;
  return (
    <ul className="delays">
      {events.map((e, i) => (
        <li key={`${e.airportCode}-${e.type}-${i}`} className={`sev-${e.severity}`}>
          <strong>{e.airportCode}</strong>
          <span>{TYPE_LABELS[e.type]}</span>
          <span className="badge">{e.severity}</span>
          <span>{e.reason}</span>
          <span className="detail">{detail(e)}</span>
        </li>
      ))}
    </ul>
  );
}