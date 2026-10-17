import cors from "cors";
import express from "express";

const TYPES = new Set(["ground_stop", "ground_delay", "delay", "closure"]);
const SEVERITIES = ["minor", "moderate", "major", "severe"];

export function createApp({ store, lookupAirport = () => null }) {
  const app = express();
  app.use(cors());

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  app.get("/api/delays", async (req, res, next) => {
    try {
      const { type, minSeverity } = req.query;
      if (type !== undefined && !TYPES.has(type))
        return res.status(400).json({ error: `type must be one of: ${[...TYPES].join(", ")}` });
      if (minSeverity !== undefined && !SEVERITIES.includes(minSeverity))
        return res.status(400).json({ error: `minSeverity must be one of: ${SEVERITIES.join(", ")}` });
      const { updatedAt, events } = await store.getCurrent();
      const floor = minSeverity ? SEVERITIES.indexOf(minSeverity) : 0;
      const filtered = events.filter((e) => (!type || e.type === type) && SEVERITIES.indexOf(e.severity) >= floor);
      const withAirports = filtered.map((e) => ({ ...e, airport: lookupAirport(e.airportCode) }));
      res.json({ updatedAt, count: withAirports.length, events: withAirports });
    } catch (err) { next(err); }
  });

  app.get("/api/airports/:code/history", async (req, res, next) => {
    try {
      const code = req.params.code.toUpperCase();
      if (!/^[A-Z0-9]{3,4}$/.test(code)) return res.status(400).json({ error: "invalid airport code" });
      res.json({ code, history: await store.getHistory(code) });
    } catch (err) { next(err); }
  });

  app.use((err, _req, res, _next) => { console.error(err); res.status(500).json({ error: "internal error" }); });
  return app;
}