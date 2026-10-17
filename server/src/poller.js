import { parseFaaXml } from "./parseFaaXml.js";
export const FAA_URL = "https://nasstatus.faa.gov/api/airport-status-information";

export async function pollOnce({ store, fetchImpl = fetch, url = FAA_URL }) {
  const res = await fetchImpl(url, { headers: { Accept: "application/xml" } });
  if (!res.ok) throw new Error(`FAA feed responded ${res.status}`);
  const snapshot = parseFaaXml(await res.text());
  await store.saveSnapshot(snapshot);
  return snapshot;
}

export function startPoller({ store, intervalMs = 60_000, log = console }) {
  const run = () => pollOnce({ store }).then(
    (s) => log.info?.(`polled FAA: ${s.events.length} events`),
    (err) => log.error?.(`poll failed: ${err.message}`),
  );
  run();
  const timer = setInterval(run, intervalMs);
  return () => clearInterval(timer);
}