import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import { markersFrom } from "./mapMarkers.js";

const US_CENTER = [39.5, -98.35];

export default function DelayMap({ groups }) {
  const { markers, unmapped } = markersFrom(groups);
  return (
    <section aria-label="Map of airport delays">
      <MapContainer center={US_CENTER} zoom={4} scrollWheelZoom={false} className="map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {markers.map((m) => (
          <CircleMarker key={m.code} center={m.position} radius={8 + m.eventCount * 2} pathOptions={{ color: m.color, fillColor: m.color, fillOpacity: 0.6 }}>
            <Popup>
              <strong>{m.code}</strong> · {m.name}
              <br />
              {m.eventCount} active {m.eventCount === 1 ? "event" : "events"} ({m.severity})
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
      {unmapped.length > 0 && <p className="meta">Not shown on map (location unknown): {unmapped.join(", ")}</p>}
    </section>
  );
}