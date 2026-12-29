import { SEVERITY_COLORS } from "./mapMarkers.js";
import { rankOf } from "./network.js";

const NO_DELAY_COLOR = "#7d8894";
export const colorOf = (severity) => SEVERITY_COLORS[severity] ?? NO_DELAY_COLOR;

export function describe(node) {
  const count = node.events.length;
  const status = count ? `${count} active ${count === 1 ? "event" : "events"}, worst is ${node.severity}` : "no active delays";
  return `${node.id}${node.name ? `, ${node.name}` : ""}: ${status}`;
}

/** `opacity` is for the line, `planeOpacity` for its plane. Routes stand out more once an airport is selected. */
export function linkStyle(link, selected) {
  return {
    color: colorOf(link.severity),
    weight: 0.75 + rankOf(link.severity) * 0.5,
    opacity: selected ? 0.9 : 0.4,
    planeOpacity: selected ? 1 : 0.9,
  };
}
