import { SEVERITIES } from "./severity.js";

/** An event missing from polls for longer than this is a new episode if it comes back. */
export const MAX_GAP_MS = 60 * 60_000;
export const HISTORY_LIMIT = 500;

/** Identifies "the same event" from one poll to the next. Delay reasons can change mid-event; closure text is the closure. */
function eventKey(e) {
  if (e.type === "closure") return `closure|${e.rawReason ?? e.reason}`;
  return e.direction ? `${e.type}|${e.direction}` : e.type;
}

const worstSeverity = (a, b) => (SEVERITIES.indexOf(b) > SEVERITIES.indexOf(a) ? b : a);
const largest = (a, b) => (a == null ? (b ?? null) : b == null ? a : Math.max(a, b));

function merge(episode, e, now) {
  return {
    ...episode,
    reason: e.reason ?? null,
    severity: worstSeverity(episode.severity, e.severity),
    maxMinutes: largest(episode.maxMinutes, e.maxMinutes),
    lastSeenAt: now,
  };
}

/**
 * Compare the open episodes with a new snapshot.
 * An episode is one continuous event with its worst severity and longest delay. It ends at the last
 * poll that saw it. After a polling outage, a delay may be unrelated to the one seen before, so it
 * starts a new episode; a closure is identified by its text, so it carries on.
 */
export function reconcile(open, events, now) {
  const openByKey = new Map(open.map((ep) => [`${ep.airportCode}|${ep.key}`, ep]));
  const opened = new Map();
  const updated = new Map();

  for (const e of events) {
    const key = eventKey(e);
    const id = `${e.airportCode}|${key}`;
    const existing = openByKey.get(id);
    if (existing && (e.type === "closure" || now - existing.lastSeenAt <= MAX_GAP_MS)) {
      updated.set(id, merge(updated.get(id) ?? existing, e, now));
    } else {
      const fresh = {
        airportCode: e.airportCode,
        key,
        type: e.type,
        direction: e.direction ?? null,
        severity: e.severity,
        maxMinutes: null,
        startedAt: now,
        endedAt: null,
      };
      opened.set(id, merge(opened.get(id) ?? fresh, e, now));
    }
  }

  const closed = [...openByKey].filter(([id]) => !updated.has(id)).map(([, ep]) => ({ ...ep, endedAt: ep.lastSeenAt }));
  return { opened: [...opened.values()], updated: [...updated.values()], closed };
}

/** The API's view of an episode. */
export function toHistoryEntry(ep) {
  return {
    type: ep.type,
    direction: ep.direction,
    reason: ep.reason,
    severity: ep.severity,
    maxMinutes: ep.maxMinutes,
    startedAt: ep.startedAt.toISOString(),
    lastSeenAt: ep.lastSeenAt.toISOString(),
    endedAt: ep.endedAt?.toISOString() ?? null,
  };
}
