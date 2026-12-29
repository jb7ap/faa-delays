import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from "d3-force";

export const WIDTH = 1000;
export const HEIGHT = 640;
const MARGIN = 28;
const RANK = { minor: 1, moderate: 2, major: 3, severe: 4 };

export const rankOf = (severity) => RANK[severity] ?? 0;
export const nodeRadius = (severity) => 7 + rankOf(severity) * 2.5;
export const matchesSeverity = (severity, minSeverity) => rankOf(severity) >= rankOf(minSeverity);

const worst = (a, b) => (rankOf(a) >= rankOf(b) ? a : b);

/**
 * Which way an event slows flights. Ground stops and ground delays hold flights bound for the airport
 * at their origin, so they affect arrivals. Full closures, and delays with no stated direction, affect both.
 * Partial closures only restrict certain aircraft or hours, so they don't count against airline routes.
 */
export function affects(event) {
  if (event.type === "closure" && event.partial) return { arrivals: false, departures: false };
  if (event.type === "ground_stop" || event.type === "ground_delay") return { arrivals: true, departures: false };
  if (event.type === "delay" && event.direction === "Arrival") return { arrivals: true, departures: false };
  if (event.type === "delay" && event.direction === "Departure") return { arrivals: false, departures: true };
  return { arrivals: true, departures: true };
}

const severityOf = (node, flow) => node.events.filter((e) => affects(e)[flow]).reduce((s, e) => worst(s, e.severity), null);

/**
 * Nodes are the hub airports plus any airport with a delay. Routes between two hubs
 * flown by a single airline are marked `minor`, so they can be left out when the graph would be crowded.
 * Links are directed. Each takes the worse of its origin's departure delays and its destination's
 * arrival delays (the FAA feed has no per-route delays).
 */
export function buildNetwork(groups, { hubs, routes }) {
  const nodes = new Map(hubs.map((h) => [h.code, { id: h.code, name: h.name, lat: h.lat, lon: h.lon, hub: true, severity: null, events: [] }]));
  for (const g of groups) {
    const known = nodes.get(g.airportCode) ?? {
      id: g.airportCode,
      name: g.airport?.name ?? null,
      lat: g.airport?.lat,
      lon: g.airport?.lon,
      hub: false,
    };
    nodes.set(g.airportCode, { ...known, severity: g.severity, events: g.events });
  }

  const links = [];
  for (const [source, target, airlines] of routes) {
    const a = nodes.get(source);
    const b = nodes.get(target);
    if (!a || !b) continue;
    const minor = Boolean(a.hub && b.hub && airlines < 2);
    links.push({ id: `${source}-${target}`, source, target, minor, severity: worst(severityOf(a, "departures"), severityOf(b, "arrivals")) });
  }
  links.sort((a, b) => rankOf(a.severity) - rankOf(b.severity)); // worst drawn on top
  return { nodes: [...nodes.values()], links };
}

/** Only delayed, non-minor routes, until an airport is selected; then all of that airport's routes and no others. */
export function visibleLinks(links, { minSeverity = "", selected } = {}) {
  return links.filter(
    (l) => matchesSeverity(l.severity, minSeverity) && (selected ? l.source === selected || l.target === selected : l.severity !== null && !l.minor),
  );
}

const clamp = (value, max) => Math.min(max - MARGIN, Math.max(MARGIN, value));

/** Rough map position, so the layout starts (and tends to stay) west-to-east. */
function startPosition({ lat, lon }) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return { x: WIDTH / 2, y: HEIGHT / 2 };
  return { x: clamp(((lon + 125) / 58) * WIDTH, WIDTH), y: clamp(((50 - lat) / 26) * HEIGHT, HEIGHT) };
}

/** Settle a force-directed layout. Airports in `previous` start where they were, so updates don't jump. */
export function createLayout(nodes, links, previous = new Map()) {
  const points = nodes.map((n) => {
    const { x, y } = previous.get(n.id) ?? startPosition(n);
    return { id: n.id, x, y };
  });
  const simulation = forceSimulation(points)
    .force("link", forceLink(links.filter((l) => !l.minor).map(({ source, target }) => ({ source, target }))).id((p) => p.id).distance(170).strength(0.01))
    .force("charge", forceManyBody().strength(-420))
    .force("x", forceX(WIDTH / 2).strength(0.05))
    .force("y", forceY(HEIGHT / 2).strength(0.11))
    .force("collide", forceCollide(27))
    .force("bounds", () => {
      for (const p of points) {
        p.x = clamp(p.x, WIDTH);
        p.y = clamp(p.y, HEIGHT);
      }
    })
    .stop();
  simulation.tick(300);
  simulation.force("bounds")();
  return { simulation, points: new Map(points.map((p) => [p.id, p])) };
}

// Half a plane seen from above, nose to tail, pointing along +x. One unit long; mirrored for the other wing.
const HALF_PLANE = [[0.5, 0], [0.4, 0.06], [0.13, 0.07], [-0.14, 0.47], [-0.27, 0.47], [-0.12, 0.07], [-0.33, 0.05], [-0.43, 0.2], [-0.52, 0.2], [-0.46, 0]];
const PLANE = [...HALF_PLANE, ...HALF_PLANE.slice(1, -1).reverse().map(([x, y]) => [x, -y])];

/**
 * Points for a directed edge: a curve from a to b, and the outline of a plane halfway along, flying
 * toward b. Curves bow to one side of their direction of travel, so A to B and B to A don't overlap.
 * Radii keep the ends clear of the nodes. Routes too short to fit a plane don't get one.
 */
export function edgeShape(a, b, { startRadius = 0, endRadius = 0, planeSize = 15 } = {}) {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const length = Math.hypot(dx, dy);
  if (length <= startRadius + endRadius + planeSize) return { curve: [a, b], plane: [] };
  const bow = Math.min(length * 0.12, 40);
  const mid = { x: (a.x + b.x) / 2 - (dy / length) * bow * 2, y: (a.y + b.y) / 2 + (dx / length) * bow * 2 };
  const at = (t) => ({
    x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * mid.x + t ** 2 * b.x,
    y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * mid.y + t ** 2 * b.y,
  });
  const [from, to] = [startRadius / length, 1 - endRadius / length];
  const steps = 12;
  const curve = Array.from({ length: steps + 1 }, (_, i) => at(from + ((to - from) * i) / steps));

  const center = at(0.5); // where the curve runs parallel to the line from a to b
  const [cos, sin] = [dx / length, dy / length];
  const plane = PLANE.map(([x, y]) => ({
    x: center.x + planeSize * (x * cos - y * sin),
    y: center.y + planeSize * (x * sin + y * cos),
  }));
  return { curve, plane };
}
