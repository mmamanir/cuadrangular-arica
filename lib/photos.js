import { randomBytes, randomUUID } from "node:crypto";
import { query } from "./database.js";

const schema = `CREATE TABLE IF NOT EXISTS portraits (
  scope TEXT NOT NULL, player INTEGER NOT NULL, token TEXT UNIQUE,
  expires BIGINT, status TEXT NOT NULL, version TEXT NOT NULL,
  image TEXT, consent BIGINT, PRIMARY KEY (scope, player)
)`;

let schemaReady;
export async function setupPhotos() {
  schemaReady ??= query(schema).catch(error => {schemaReady = null; throw error;});
  await schemaReady;
}

// Legacy uploads with recorded consent are immediately usable too.
const active = "status IN ('ready','pending','approved') AND image IS NOT NULL AND consent IS NOT NULL";

export async function photos(scope, admin = false) {
  if (!scope) return [];
  await setupPhotos();
  return query("SELECT player,version,CASE WHEN status='open' THEN 'open' ELSE 'ready' END AS status" + (admin ? ",token,expires" : "") +
    " FROM portraits WHERE scope = ?" + (admin ? " AND (status='open' OR ("+active+"))" : " AND "+active), scope);
}

export async function withPhotos(state, scope, practice = false, portraits) {
  const rows = portraits ?? (state.picks.length ? await photos(scope) : []);
  return { ...state, picks: state.picks.map(pick => {
    const row = rows.find(r => r.player === pick.id);
    return { ...pick, photo: row ? "/api/photos?image=" + row.version + (practice ? "&practice=1" : "") : null };
  }) };
}

export async function inviteMissing(scope, roster) {
  const expires = Date.now() + 7 * 86400000;
  const placeholders = roster.map(() => "(?,?,?,?,'open',?)").join(",");
  const values = roster.flatMap(({id}) => [scope,id,randomBytes(32).toString("base64url"),expires,randomUUID()]);
  return query("INSERT INTO portraits(scope,player,token,expires,status,version) VALUES " + placeholders +
    " ON CONFLICT(scope,player) DO NOTHING RETURNING player", ...values);
}

export async function invite(scope, player, version) {
  const token = randomBytes(32).toString("base64url");
  const expires = Date.now() + 7 * 86400000;
  if (!version) return query(`INSERT INTO portraits(scope,player,token,expires,status,version)
    VALUES(?,?,?,?,'open',?) ON CONFLICT(scope,player) DO NOTHING RETURNING player`,
    scope, player, token, expires, randomUUID());
  return query(`UPDATE portraits SET token=?, expires=?, version=?, status='open', image=NULL, consent=NULL
    WHERE scope=? AND player=? AND version=? AND status='open' RETURNING player`,
    token, expires, randomUUID(), scope, player, version);
}

export async function lookup(scope, token) {
  return (await query("SELECT player FROM portraits WHERE scope=? AND token=? AND status='open' AND expires>?",
    scope, token, Date.now()))[0];
}

export async function submit(scope, token, image) {
  return query(`UPDATE portraits SET image=?, consent=?, version=?, status='ready', token=NULL
    WHERE scope=? AND token=? AND expires>? AND status='open' RETURNING player`,
    image, Date.now(), randomUUID(), scope, token, Date.now());
}

export async function removePortrait(scope, player, version) {
  return query("DELETE FROM portraits WHERE scope=? AND player=? AND version=? RETURNING player", scope, player, version);
}

export async function photoData(scope, version) {
  return (await query("SELECT player,image FROM portraits WHERE scope=? AND version=? AND "+active,
    scope, version))[0];
}

export async function clearPhotos(scope) {
  await setupPhotos();
  await query("DELETE FROM portraits WHERE scope=?",scope);
}

export async function replacePortrait(scope,player,image) {
  return query(`INSERT INTO portraits(scope,player,status,version,image,consent)
    VALUES(?,?,'ready',?,?,?) ON CONFLICT(scope,player) DO UPDATE SET
    token=NULL,expires=NULL,status='ready',version=excluded.version,image=excluded.image,consent=excluded.consent
    RETURNING player`,scope,player,randomUUID(),image,Date.now());
}

export async function revokeInvitations(scope) {
  await setupPhotos();
  await query("DELETE FROM portraits WHERE scope=? AND status='open'",scope);
}

export async function uploadByOrganizer(scope,player,version,image) {
  if (version) return query(`UPDATE portraits SET token=NULL,expires=NULL,status='ready',version=?,image=?,consent=?
    WHERE scope=? AND player=? AND version=? RETURNING player`,randomUUID(),image,Date.now(),scope,player,version);
  return query(`INSERT INTO portraits(scope,player,status,version,image,consent)
    VALUES(?,?,'ready',?,?,?) ON CONFLICT(scope,player) DO NOTHING RETURNING player`,
    scope,player,randomUUID(),image,Date.now());
}
