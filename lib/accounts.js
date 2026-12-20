import { randomBytes, createHmac, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { isPractice } from "./player-mode.js";
import { promisify } from "node:util";
import { query } from "./database.js";

const derive = promisify(scrypt);
let ready;
export async function setupAccounts() {
  ready ??= query(`CREATE TABLE IF NOT EXISTS player_logins (
    scope TEXT NOT NULL, player INTEGER NOT NULL, username TEXT NOT NULL,
    salt TEXT NOT NULL, digest TEXT NOT NULL, session_hash TEXT, expires BIGINT,
    attempts INTEGER DEFAULT 0, retry_after BIGINT DEFAULT 0, accessed INTEGER DEFAULT 0,
    PRIMARY KEY(scope, player), UNIQUE(scope, username)
  )`).then(()=>query(`CREATE TABLE IF NOT EXISTS player_legacy_codes (
    scope TEXT NOT NULL, player INTEGER NOT NULL, login_salt TEXT NOT NULL, digest TEXT NOT NULL,
    PRIMARY KEY(scope,player)
  )`)).then(()=>query(`CREATE TABLE IF NOT EXISTS player_access_links (
    token_hash TEXT PRIMARY KEY, scope TEXT NOT NULL, player INTEGER NOT NULL,
    login_salt TEXT NOT NULL, expires BIGINT NOT NULL
  )`)).catch(error=>{ready=null;throw error});
  await ready;
}

export function usernames(roster, existing = []) {
  const taken = new Set(existing.map(row=>row.username));
  return [...roster].sort((a,b)=>a.id-b.id).map(({name,id})=>{
    const account = existing.find(row=>row.player===id);
    if (account) return {player:id,username:account.username};
    const base = name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
      .replace(/[^a-z0-9]+/g,".").replace(/^\.|\.$/g,"") || "jugador";
    let username=base, i=1;
    while(taken.has(username)) username=base+"."+ ++i;
    taken.add(username);
    return {player:id,username};
  });
}

export async function listAccounts(scope) {
  await setupAccounts();
  return query("SELECT player,username,accessed FROM player_logins WHERE scope=? ORDER BY player",scope);
}

// Only server-generated tournament codes can be reissued. Never derive user-chosen passwords.
function managedCode(scope,player,salt) {
  const secret = process.env.PLAYER_CODE_SECRET || process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("Falta el secreto para claves de jugadores.");
  const bytes=createHmac("sha256",secret)
    .update(JSON.stringify(["arica/player-code/v2",scope,player,salt])).digest();
  const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(bytes.subarray(0,12),b=>alphabet[b & 31]).join("");
}

export async function revealCode(scope,player) {
  await setupAccounts();
  const [row]=await query("SELECT salt,digest FROM player_logins WHERE scope=? AND player=?",scope,player);
  if (!row) return null;
  const code=managedCode(scope,player,row.salt);
  const derived=await derive(code,row.salt,32);
  if (row.salt.startsWith("v2:")) {
    return timingSafeEqual(derived,Buffer.from(row.digest,"hex")) ? code : null;
  }
  // The original random passwords cannot be recovered. Issue a stable code on
  // first admin request, bound to this exact login so a reset revokes both.
  if (!/^[a-f0-9]{32}$/.test(row.salt)) return null;
  await query(`INSERT INTO player_legacy_codes(scope,player,login_salt,digest)
    VALUES(?,?,?,?) ON CONFLICT(scope,player) DO NOTHING`,scope,player,row.salt,derived.toString("hex"));
  const [saved]=await query(`SELECT c.digest FROM player_legacy_codes c JOIN player_logins l
    ON l.scope=c.scope AND l.player=c.player AND l.salt=c.login_salt
    WHERE c.scope=? AND c.player=? AND c.login_salt=?`,scope,player,row.salt);
  return saved && timingSafeEqual(derived,Buffer.from(saved.digest,"hex")) ? code : null;
}

async function makeKey(scope,player) {
  const salt = "v2:"+randomBytes(16).toString("hex");
  const password=managedCode(scope,player,salt);
  const digest = (await derive(password,salt,32)).toString("hex");
  return {password,salt,digest};
}

export async function generateAccounts({roster,photoScope},resetId) {
  const existing = await listAccounts(photoScope);
  const fresh = [];
  for (const row of usernames(roster,existing)) {
    const found = existing.find(r=>r.player===row.player);
    if (resetId != null ? row.player !== resetId || !found : found) continue;
    fresh.push({...row,...await makeKey(photoScope,row.player)});
  }
  if (!fresh.length) return [];
  const update = resetId != null ?
    "DO UPDATE SET salt=excluded.salt,digest=excluded.digest,session_hash=NULL,expires=NULL,attempts=0,retry_after=0,accessed=0" : "DO NOTHING";
  const written = await query("INSERT INTO player_logins(scope,player,username,salt,digest) VALUES " +
    fresh.map(()=>"(?,?,?,?,?)").join(",")+" ON CONFLICT(scope,player) "+update+" RETURNING player",
    ...fresh.flatMap(r=>[photoScope,r.player,r.username,r.salt,r.digest]));
  if (resetId != null) {
    await query("DELETE FROM player_legacy_codes WHERE scope=? AND player=?",photoScope,resetId);
    await query("DELETE FROM player_access_links WHERE scope=? AND player=?",photoScope,resetId);
  }
  return fresh.filter(r=>written.some(w=>w.player===r.player)).map(({player,username,password})=>({player,username,password}));
}

const hash = token=>createHash("sha256").update(token).digest("hex");
export const COOKIE = "arica_player";
export const playerCookie=request=>isPractice(request)?COOKIE+"_practice":COOKIE;
export const SESSION_SECONDS = 7*86400;
const LINK_LIFETIME_MS = 7*86400000;

export async function createAccessLink(scope,player) {
  await setupAccounts();
  const token=randomBytes(32).toString("base64url");
  const now=Date.now();
  await query("DELETE FROM player_access_links WHERE expires<=?",now);
  // A new invitation must not invalidate another message already sent.
  const saved=await query(`INSERT INTO player_access_links(token_hash,scope,player,login_salt,expires)
    SELECT ?,scope,player,salt,? FROM player_logins WHERE scope=? AND player=? RETURNING player`,
    hash(token),now+LINK_LIFETIME_MS,scope,player);
  return saved.length ? token : null;
}

export async function authenticateLink(scope,link,roster) {
  if (!scope || !roster?.length || typeof link!=="string" || !/^[A-Za-z0-9_-]{43}$/.test(link)) return null;
  await setupAccounts();
  // Check membership, expiration and revocation in the same write that starts the session.
  const ids=roster.map(p=>p.id);
  return startSession(scope,`player IN (${ids.map(()=>"?").join(",")}) AND EXISTS (
    SELECT 1 FROM player_access_links a WHERE a.token_hash=? AND a.expires>?
      AND a.scope=player_logins.scope AND a.player=player_logins.player AND a.login_salt=player_logins.salt
  )`,...ids,hash(link),Date.now());
}

export async function authenticate(scope,username,password,roster) {
  await setupAccounts();
  const now=Date.now();
  const [row]=await query(`UPDATE player_logins SET
    attempts=CASE WHEN retry_after<=? THEN 1 ELSE attempts+1 END,
    retry_after=CASE WHEN retry_after<=? THEN ? ELSE retry_after END
    WHERE scope=? AND username=? AND (attempts<8 OR retry_after<=?)
    RETURNING player,salt,digest`,now,now,now+300000,scope,username,now);
  if(!row || (roster && !roster.some(p=>p.id===row.player))) return null;
  const derived=await derive(password,row.salt,32);
  if (!timingSafeEqual(derived,Buffer.from(row.digest,"hex"))) {
    if (row.salt.startsWith("v2:")) return null;
    const [extra]=await query("SELECT digest FROM player_legacy_codes WHERE scope=? AND player=? AND login_salt=?",scope,row.player,row.salt);
    if (!extra || !timingSafeEqual(derived,Buffer.from(extra.digest,"hex"))) return null;
  }
  return startSession(scope,"player=? AND digest=?",row.player,row.digest);
}

async function startSession(scope,condition,...values) {
  const token=randomBytes(32).toString("hex");
  const saved=await query(`UPDATE player_logins SET session_hash=?,expires=?,attempts=0,retry_after=0,accessed=1
    WHERE scope=? AND ${condition} RETURNING player`,
    hash(token),Date.now()+SESSION_SECONDS*1000,scope,...values);
  return saved.length ? token : null;
}

export async function currentPlayer(request,scope) {
  const token=request.cookies.get(playerCookie(request))?.value;
  if (!scope || !token) return null;
  await setupAccounts();
  return (await query("SELECT player,username FROM player_logins WHERE scope=? AND session_hash=? AND expires>?",
    scope,hash(token),Date.now()))[0];
}

export async function logout(request,scope) {
  const token=request.cookies.get(playerCookie(request))?.value;
  if (token && scope) {
    await setupAccounts();
    await query("UPDATE player_logins SET session_hash=NULL,expires=NULL WHERE scope=? AND session_hash=?",scope,hash(token));
  }
}

export async function closeSessions(scope) {
  await setupAccounts();
  await query("DELETE FROM player_access_links WHERE scope=?",scope);
  await query("UPDATE player_logins SET session_hash=NULL,expires=NULL WHERE scope=?",scope);
}

export async function clearAccounts(scope) {
  await setupAccounts();
  await query("DELETE FROM player_access_links WHERE scope=?",scope);
  await query("DELETE FROM player_legacy_codes WHERE scope=?",scope);
  await query("DELETE FROM player_logins WHERE scope=?",scope);
}
