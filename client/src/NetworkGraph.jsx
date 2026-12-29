import { useEffect, useMemo, useReducer, useRef } from "react";
import { createLayout, edgeShape, HEIGHT, matchesSeverity, nodeRadius, visibleLinks, WIDTH } from "./network.js";
import { colorOf, describe, linkStyle } from "./networkStyle.js";

const toPath = (points) => points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join("");

export default function NetworkGraph({ network, minSeverity, selected, onSelect }) {
  const { nodes, links } = network;
  const svg = useRef(null);
  const drag = useRef(null);
  const previous = useRef(new Map());
  const [, redraw] = useReducer((n) => n + 1, 0);

  // Lay out again only when airports come or go, not on every poll or filter change.
  const layoutKey = nodes.map((n) => n.id).join();
  const { simulation, points } = useMemo(() => createLayout(nodes, links, previous.current), [layoutKey]);
  useEffect(() => {
    previous.current = points;
    simulation.on("tick", redraw);
    return () => simulation.on("tick", null).stop();
  }, [simulation, points]);

  const radius = new Map(nodes.map((n) => [n.id, nodeRadius(n.severity)]));
  const visible = new Set(nodes.filter((n) => matchesSeverity(n.severity, minSeverity)).map((n) => n.id));
  const shownLinks = visibleLinks(links, { minSeverity, selected });

  function toGraph(e) {
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());
  }
  function startDrag(e, id) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id, x: e.clientX, y: e.clientY, moved: false };
  }
  function moveDrag(e) {
    const d = drag.current;
    if (!d || d.done) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return; // still a click
    if (!d.moved) simulation.alphaTarget(0.2).restart();
    d.moved = true;
    const { x, y } = toGraph(e);
    Object.assign(points.get(d.id), { fx: x, fy: y });
  }
  function endDrag() {
    const d = drag.current;
    if (!d || d.done) return;
    d.done = true;
    if (!d.moved) return;
    Object.assign(points.get(d.id), { fx: null, fy: null });
    simulation.alphaTarget(0);
  }
  function click(id) {
    if (!drag.current?.moved) onSelect(id);
    drag.current = null;
  }

  return (
    <svg ref={svg} className="network" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="group" aria-label="Airport route network">
      <g>
        {shownLinks.map((l) => {
          const [a, b] = [points.get(l.source), points.get(l.target)];
          const { color, weight, opacity, planeOpacity } = linkStyle(l, selected);
          const { curve, plane } = edgeShape(a, b, { startRadius: radius.get(l.source), endRadius: radius.get(l.target) });
          return (
            <g key={l.id}>
              <path
                data-route={l.id}
                data-severity={l.severity ?? "none"}
                d={toPath(curve)}
                fill="none"
                stroke={color}
                strokeWidth={weight}
                strokeOpacity={opacity}
              />
              {plane.length > 0 && <path className="plane" d={`${toPath(plane)}Z`} fill={color} fillOpacity={planeOpacity} />}
            </g>
          );
        })}
      </g>
      {nodes.map((n) => {
        const p = points.get(n.id);
        const shown = visible.has(n.id);
        const r = nodeRadius(n.severity);
        const interactive = shown
          ? {
              role: "button",
              tabIndex: 0,
              "aria-label": describe(n),
              "aria-pressed": n.id === selected,
              onClick: () => click(n.id),
              onKeyDown: (e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                onSelect(n.id);
              },
              onPointerDown: (e) => startDrag(e, n.id),
              onPointerMove: moveDrag,
              onPointerUp: endDrag,
              onPointerCancel: endDrag,
            }
          : { "aria-hidden": true };
        return (
          <g key={n.id} className={`node${shown ? "" : " node-dimmed"}`} transform={`translate(${p.x},${p.y})`} {...interactive}>
            {shown && <title>{describe(n)}</title>}
            <circle className="node-hit" r={Math.max(r, 16)} />
            <circle className="node-dot" r={r} fill={colorOf(n.severity)} />
            <text y={r + 11}>{n.id}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function NetworkLegend() {
  return (
    <ul className="legend" aria-label="Legend">
      {[null, "minor", "moderate", "major", "severe"].map((s) => (
        <li key={s ?? "none"}>
          <svg width="36" height="36" aria-hidden="true">
            <circle cx="18" cy="18" r={nodeRadius(s)} fill={colorOf(s)} />
          </svg>
          {s ?? "no delays"}
        </li>
      ))}
    </ul>
  );
}
