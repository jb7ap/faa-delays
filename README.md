# FAA Airport Delays

A full-stack app that polls the FAA's public airport status feed, normalizes it into typed events, and shows active ground stops, ground delays, arrival/departure delays, and closures with filtering.

**Stack:** React (Vite) · Node.js/Express · Postgres · Vitest · Testing Library · Supertest · GitHub Actions

![Screenshot](docs/screenshot.png)

## Run it

```bash
# terminal 1: API on http://localhost:3001
cd server && npm install && npm run dev

# terminal 2: UI on http://localhost:5173
cd client && npm install && npm run dev
```

By default the server keeps everything in memory. To keep history across restarts, point it at Postgres; it creates its tables on startup:

```bash
docker compose up -d
cd server && DATABASE_URL=postgres://postgres:postgres@localhost:5432/faa_delays npm run dev
```

## Tests
```bash
cd server && npm test
cd client && npm test

# browser tests (Playwright); install both packages first
cd client && npx playwright install chromium && npm run test:e2e
```

The browser tests run the real API against a saved FAA snapshot, so results don't depend on live delays.

The Postgres tests are skipped unless `TEST_DATABASE_URL` is set. CI always runs them. They work in a temporary schema, so they can share the development database:

```bash
cd server && TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/faa_delays npm test
```

## How it works
- `server/src/parseFaaXml.js` parses the FAA XML feed into normalized events with a derived severity.
- `server/src/poller.js` fetches the feed every minute. A failed poll keeps serving the last good data, and it checks `res.ok` because `fetch` doesn't reject on 4xx/5xx.
- `server/src/app.js` exposes `GET /api/delays?type=&minSeverity=` and `GET /api/airports/:code/history` with input validation.
- The store is injected, so the API tests run without a database. `memoryStore.js` and `postgresStore.js` pass the same test suite.
- `server/src/episodes.js` turns repeated polls into history: one entry per continuous event, with its start, end, worst severity, and longest delay.
- `client/src/NetworkPage.jsx` (at `#/network`) draws airports and routes on OpenStreetMap, or as a D3 force-directed graph. Click an airport for its delays, or filter by severity.
- `client/src/useDelays.js` polls the API and handles loading, errors, and request cleanup.

## Design decisions
- **Validated against real FAA data.** My first assumptions about the feed were wrong: reason strings aren't `CODE:Label`, and closures are NOTAM text. Many are partial (general aviation only, or daily windows), so they're flagged as partial instead of "severe."
- **Ground delays are graded by average delay**, not maximum, so a 44-minute average and a 101-minute average aren't both "major."
- **Polling with a cached snapshot**, so the UI doesn't depend on FAA uptime.
- **Routes are directed.** Ground stops, ground delays, and arrival delays color routes into an airport; departure delays color routes out; full closures color both. Partial closures color neither, since they only restrict certain aircraft or hours. The FAA feed has no per-route delays, so a colored route means flights that way are exposed to a delay, not that they are late.

## Data sources
- Delays: [FAA NAS Status](https://nasstatus.faa.gov/)
- Airports: [OurAirports](https://ourairports.com/data/) (public domain)
- Routes: [OpenFlights](https://openflights.org/data), under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). `client/src/data/routes.json` is derived from it and shared under the same license. The data was last updated in 2017. Rebuild it with `cd client && node scripts/buildRoutes.js path/to/routes.dat`.

## Roadmap
- [ ] TypeScript
- [ ] Group events by airport
- [ ] Airport names and map view
- [x] Postgres store
- [x] End-to-end test
