-- Runs on every startup, so each statement must be safe to repeat.

-- The latest poll, served by GET /api/delays. Always a single row.
CREATE TABLE IF NOT EXISTS current_snapshot (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  updated_at text,            -- the FAA's own timestamp text, passed through as is
  events jsonb NOT NULL
);

-- One row per continuous event, not one per poll. See episodes.js.
CREATE TABLE IF NOT EXISTS episodes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  airport_code text NOT NULL,
  event_key text NOT NULL,
  type text NOT NULL,
  direction text,
  reason text,
  severity text NOT NULL,     -- worst seen
  max_minutes integer,        -- longest seen
  started_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL,
  ended_at timestamptz        -- null while active
);

CREATE INDEX IF NOT EXISTS episodes_open ON episodes (airport_code) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS episodes_by_airport ON episodes (airport_code, started_at DESC, id DESC);
