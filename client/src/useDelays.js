import { useEffect, useState } from "react";

export function useDelays({ type = "", minSeverity = "", intervalMs = 60_000 } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: true });

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (type) params.set("type", type);
    if (minSeverity) params.set("minSeverity", minSeverity);

    async function load() {
      try {
        const res = await fetch(`/api/delays?${params}`, { signal: controller.signal });
        if (!res.ok) throw new Error(`Request failed (${res.status})`);
        setState({ data: await res.json(), error: null, loading: false });
      } catch (err) {
        if (err.name === "AbortError") return;
        setState((s) => ({ ...s, error: err.message, loading: false }));
      }
    }

    setState((s) => ({ ...s, loading: true }));
    load();
    const timer = setInterval(load, intervalMs);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [type, minSeverity, intervalMs]);

  return state;
}