export function createMemoryStore() {
    let current = { updatedAt: null, events: [] };
    const history = new Map();
    return {
        async saveSnapshot({ updatedAt, events }) {
            current = { updatedAt, events };
            const at = new Date().toISOString();
            for (const e of events) {
                const list = history.get(e.airportCode) ?? [];
                list.push({at, type: e.type, severity: e.severity, maxMinutes: e.maxMinutes ?? null});
                history.set(e.airportCode, list.slice(-500));
            }
        },
        async getCurrent() { return current; },
        async getHistory(code) { return history.get(code) ?? []; },
    };
}