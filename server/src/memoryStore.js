import { HISTORY_LIMIT, reconcile, toHistoryEntry } from "./episodes.js";

export function createMemoryStore({ now = () => new Date() } = {}) {
  let current = { updatedAt: null, events: [] };
  let open = [];
  const ended = new Map();
  return {
    async saveSnapshot({ updatedAt, events }) {
      const { opened, updated, closed } = reconcile(open, events, now());
      current = { updatedAt, events };
      open = [...updated, ...opened];
      for (const ep of closed) {
        const list = ended.get(ep.airportCode) ?? [];
        ended.set(ep.airportCode, [...list, ep].slice(-HISTORY_LIMIT));
      }
    },
    async getCurrent() { return current; },
    /** Oldest first, limited to the most recent episodes. */
    async getHistory(code) {
      return [...(ended.get(code) ?? []), ...open.filter((ep) => ep.airportCode === code)]
        .sort((a, b) => a.startedAt - b.startedAt)
        .slice(-HISTORY_LIMIT)
        .map(toHistoryEntry);
    },
    async close() {},
  };
}
