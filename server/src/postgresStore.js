import { readFileSync } from "node:fs";
import pg from "pg";
import { HISTORY_LIMIT, reconcile, toHistoryEntry } from "./episodes.js";

const SCHEMA = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
const LOCK_ID = 7_203_311; // arbitrary, only has to be the same for every server sharing the database

function fromRow(r) {
  return {
    id: r.id,
    airportCode: r.airport_code,
    key: r.event_key,
    type: r.type,
    direction: r.direction,
    reason: r.reason,
    severity: r.severity,
    maxMinutes: r.max_minutes,
    startedAt: r.started_at,
    lastSeenAt: r.last_seen_at,
    endedAt: r.ended_at,
  };
}

/** Connects, creates missing tables, and resolves to a store. Rejects if the database is unreachable. */
export async function createPostgresStore({ connectionString, now = () => new Date(), log = console }) {
  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 10_000 });
  // Without a listener, a dropped idle connection would crash the process.
  pool.on("error", (err) => log.error?.(`postgres connection lost: ${err.message}`));

  /** One transaction at a time, across servers too. */
  async function exclusively(work) {
    const client = await pool.connect();
    let failure;
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock($1)", [LOCK_ID]);
      await work(client);
      await client.query("COMMIT");
    } catch (err) {
      failure = err;
      throw err;
    } finally {
      client.release(failure); // passing an error discards the connection, which rolls back
    }
  }

  try {
    await exclusively((client) => client.query(SCHEMA));
  } catch (err) {
    await pool.end();
    throw err;
  }

  return {
    async saveSnapshot({ updatedAt, events }) {
      await exclusively(async (client) => {
        const { rows } = await client.query("SELECT * FROM episodes WHERE ended_at IS NULL");
        const { opened, updated, closed } = reconcile(rows.map(fromRow), events, now());

        for (const ep of [...updated, ...closed]) {
          await client.query(
            "UPDATE episodes SET reason = $2, severity = $3, max_minutes = $4, last_seen_at = $5, ended_at = $6 WHERE id = $1",
            [ep.id, ep.reason, ep.severity, ep.maxMinutes, ep.lastSeenAt, ep.endedAt],
          );
        }
        for (const ep of opened) {
          await client.query(
            `INSERT INTO episodes (airport_code, event_key, type, direction, reason, severity, max_minutes, started_at, last_seen_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [ep.airportCode, ep.key, ep.type, ep.direction, ep.reason, ep.severity, ep.maxMinutes, ep.startedAt, ep.lastSeenAt],
          );
        }
        await client.query(
          `INSERT INTO current_snapshot (updated_at, events) VALUES ($1, $2)
           ON CONFLICT (id) DO UPDATE SET updated_at = EXCLUDED.updated_at, events = EXCLUDED.events`,
          [updatedAt, JSON.stringify(events)],
        );
      });
    },

    async getCurrent() {
      const { rows } = await pool.query("SELECT updated_at, events FROM current_snapshot");
      return rows[0] ? { updatedAt: rows[0].updated_at, events: rows[0].events } : { updatedAt: null, events: [] };
    },

    /** Oldest first, limited to the most recent episodes. */
    async getHistory(code) {
      const { rows } = await pool.query(
        "SELECT * FROM episodes WHERE airport_code = $1 ORDER BY started_at DESC, id DESC LIMIT $2",
        [code, HISTORY_LIMIT],
      );
      return rows.reverse().map((r) => toHistoryEntry(fromRow(r)));
    },

    async close() { await pool.end(); },
  };
}
