import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import pg from "pg";
import { emptyDraw } from "./tournament.js";

export class StoreUnavailable extends Error {}

let database;
export function getDatabase() {
  if (database) return database;
  if (process.env.DATABASE_URL) {
    database = { pool: new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 10_000 }) };
  } else {
    if (process.env.VERCEL) throw new StoreUnavailable("Configura DATABASE_URL para habilitar el sorteo real.");
    const path = resolve(/* turbopackIgnore: true */ process.env.LOCAL_DATABASE_PATH || ".data/futbol.sqlite");
    mkdirSync(dirname(path), { recursive: true });
    const local = new DatabaseSync(path);
    local.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
    database = { local };
  }
  return database;
}

const schema = `CREATE TABLE IF NOT EXISTS tournament (
  id INTEGER PRIMARY KEY,
  revision INTEGER NOT NULL,
  body TEXT NOT NULL
)`;

export async function initializeTournament() {
  const { pool, local } = getDatabase();
  if (pool) await pool.query(schema);
  else local.exec(schema);
}

export async function loadTournament() {
  const { pool, local } = getDatabase();
  const query = "SELECT revision, body FROM tournament WHERE id = 1";
  const row = pool ? (await pool.query(query)).rows[0] : local.prepare(query).get();
  return row ? { revision: row.revision, state: JSON.parse(row.body) } : { revision: 0, state: emptyDraw() };
}

export async function saveTournament(revision, state) {
  const { pool, local } = getDatabase();
  const body = JSON.stringify(state);
  if (revision === 0) {
    const query = "INSERT INTO tournament (id, revision, body) VALUES (1, 1, PLACEHOLDER) ON CONFLICT (id) DO NOTHING";
    return pool ? (await pool.query(query.replace("PLACEHOLDER", "$1"), [body])).rowCount === 1
      : local.prepare(query.replace("PLACEHOLDER", "?")).run(body).changes === 1;
  }
  if (pool) return (await pool.query(
    "UPDATE tournament SET revision = revision + 1, body = $1 WHERE id = 1 AND revision = $2",
    [body, revision],
  )).rowCount === 1;
  return local.prepare("UPDATE tournament SET revision = revision + 1, body = ? WHERE id = 1 AND revision = ?")
    .run(body, revision).changes === 1;
}

export async function query(sql, ...values) {
  const { pool, local } = getDatabase();
  if (pool) {
    let i = 0;
    return (await pool.query(sql.replaceAll("?", () => "$" + ++i), values)).rows;
  }
  return local.prepare(sql).all(...values);
}
