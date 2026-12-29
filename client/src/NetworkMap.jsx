import "leaflet/dist/leaflet.css";
import { divIcon } from "leaflet";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, Marker, Polygon, Polyline, TileLayer, useMapEvents } from "react-leaflet";
import { edgeShape, matchesSeverity, rankOf, visibleLinks } from "./network.js";
import { colorOf, describe, linkStyle } from "./networkStyle.js";

const US_CENTER = [38.5, -97];

// Keeps Guam west of Hawaii, so its routes don't cross the whole map.
const positionOf = ({ lat, lon }) => [lat, lon > 0 ? lon - 360 : lon];

const iconSize = (severity) => 10 + rankOf(severity) * 3;

function airportIcon(id, severity) {
  const size = iconSize(severity);
  const content = document.createElement("div");
  const dot = document.createElement("span");
  dot.className = "map-dot";
  dot.style.background = colorOf(severity);
  const label = document.createElement("span");
  label.className = "map-label";
  label.textContent = id;
  content.append(dot, label);
  return divIcon({ html: content, className: "map-node", iconSize: [size, size] });
}

function AirportMarker({ node, shown, selected, onSelect }) {
  const marker = useRef(null);
  const icon = useMemo(() => airportIcon(node.id, node.severity), [node.id, node.severity]);
  const label = describe(node);

  // Leaflet owns this element, so its accessible name and state are set directly.
  useEffect(() => {
    const el = marker.current?.getElement();
    if (!el) return;
    if (!shown) return el.setAttribute("aria-hidden", "true");
    el.setAttribute("aria-label", label);
    el.setAttribute("aria-pressed", String(selected));
  }, [icon, label, selected, shown]);

  return (
    <Marker
      ref={marker}
      position={positionOf(node)}
      icon={icon}
      title={shown ? label : ""}
      interactive={shown}
      keyboard={shown}
      opacity={shown ? 1 : 0.3}
      zIndexOffset={rankOf(node.severity) * 1000}
      eventHandlers={{
        click: () => onSelect(node.id),
        keydown: ({ originalEvent: e }) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          onSelect(node.id);
        },
      }}
    />
  );
}

/** Curves and planes are shaped in screen pixels, so they're recomputed for each zoom level. */
function Routes({ links, airports, selected }) {
  const [zoom, setZoom] = useState(null);
  const map = useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  const level = zoom ?? map.getZoom();
  const shapes = useMemo(() => {
    const toLatLng = (p) => map.unproject([p.x, p.y], level);
    return links.map((l) => {
      const [a, b] = [airports.get(l.source), airports.get(l.target)];
      const { curve, plane } = edgeShape(map.project(positionOf(a), level), map.project(positionOf(b), level), {
        startRadius: iconSize(a.severity) / 2,
        endRadius: iconSize(b.severity) / 2,
      });
      return { link: l, curve: curve.map(toLatLng), plane: plane.map(toLatLng) };
    });
  }, [map, level, links, airports]);

  return shapes.map(({ link, curve, plane }) => {
    const { planeOpacity, ...line } = linkStyle(link, selected);
    return (
      <Fragment key={link.id}>
        <Polyline positions={curve} pathOptions={line} smoothFactor={0} interactive={false} />
        {plane.length > 0 && (
          <Polygon
            className="plane"
            positions={plane}
            pathOptions={{ stroke: false, fillColor: line.color, fillOpacity: planeOpacity }}
            smoothFactor={0}
            interactive={false}
          />
        )}
      </Fragment>
    );
  });
}

export default function NetworkMap({ network, minSeverity, selected, onSelect }) {
  const located = useMemo(
    () => new Map(network.nodes.filter((n) => Number.isFinite(n.lat) && Number.isFinite(n.lon)).map((n) => [n.id, n])),
    [network],
  );
  const links = useMemo(
    () => visibleLinks(network.links, { minSeverity, selected }).filter((l) => located.has(l.source) && located.has(l.target)),
    [network, located, minSeverity, selected],
  );
  const unmapped = network.nodes.filter((n) => !located.has(n.id)).map((n) => n.id);

  return (
    <div role="group" aria-label="Airport route network">
      <MapContainer center={US_CENTER} zoom={4} scrollWheelZoom={false} className="network-map">
        <TileLayer
          className="muted-tiles"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Routes links={links} airports={located} selected={selected} />
        {[...located.values()].map((n) => {
          const shown = matchesSeverity(n.severity, minSeverity);
          return <AirportMarker key={`${n.id}-${shown}`} node={n} shown={shown} selected={n.id === selected} onSelect={onSelect} />;
        })}
      </MapContainer>
      {unmapped.length > 0 && <p className="meta">Not shown on map (location unknown): {unmapped.join(", ")}</p>}
    </div>
  );
}
