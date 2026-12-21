import { activeRows } from "../../../lib/player-registry.js";
import { archives } from "../../../lib/events.js";
import { currentPlayer } from "../../../lib/accounts.js";
import { environment, saveEnvironment } from "../../../lib/environments.js";
import { retiredMode } from "../../../lib/player-mode.js";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { getAuth } from "../../../lib/auth.js";
import { loadTournament, saveTournament } from "../../../lib/database.js";
import { uploadByOrganizer, replacePortrait, inviteMissing, invite, lookup, photoData, photos, removePortrait, setupPhotos, submit } from "../../../lib/photos.js";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const json = (data, status = 200) => Response.json(data, { headers, status });
const denied = () => json({error:"El enlace venció o ya fue usado. Pide otro al organizador."}, 404);
const failed = () => json({error:"No se pudo acceder a las fotografías. Intenta nuevamente."}, 503);
const admin = request => getAuth().api.getSession({headers:request.headers});

export async function GET(request) {
  if (retiredMode(request)) return json({error:"Este modo ya no está disponible."},410);
  try {
    const version = new URL(request.url).searchParams.get("image");
    if (!version && !await admin(request)) return json({error:"Inicia sesión."},401);
    const {state:stored}=await loadTournament();
    const eventId=new URL(request.url).searchParams.get("event");
    if (version && eventId) {
      const archive=archives(stored).find(a=>a.event.id===eventId);
      if (!archive?.scope) return denied();
      await setupPhotos();
      const row=await photoData(archive.scope,version);
      if (!row || !archive.draw.picks.some(p=>p.id===row.player)) return denied();
      return new Response(Buffer.from(row.image,"base64"),{headers:{...headers,"Content-Type":"image/webp"}});
    }
    const state=environment(stored);
    if (!version) return json({scope:state.photoScope, rows:activeRows(state,await photos(state.photoScope,true))});
    if (!state.photoScope || version.length !== 36) return denied();
    await setupPhotos();
    const row = await photoData(state.photoScope,version);
    if (!row || !state.roster.some(p=>p.id===row.player)) return denied();
    const published = state.picks.some(p => p.id === row.player);
    if (!published && (await currentPlayer(request,state.photoScope))?.player !== row.player && !await admin(request)) return denied();
    return new Response(Buffer.from(row.image,"base64"),{headers:{...headers,"Content-Type":"image/webp"}});
  } catch { return failed(); }
}

export async function POST(request) {
  if (retiredMode(request)) return json({error:"Este modo ya no está disponible."},410);
  try {
    if (request.headers.get("origin") !== new URL(process.env.BETTER_AUTH_URL || request.url).origin)
      return json({error:"Origen inválido."},403);
    if (!request.headers.get("content-type")?.startsWith("application/json") ||
        Number(request.headers.get("content-length")) > 800000) return json({error:"Formato inválido."},400);
    const { action, token, image, consent, player, version, scope } = await request.json();
    const guest = action === "check" || action === "send";
    const self = action === "self";
    if (!guest && !self && !await admin(request)) return json({error:"Inicia sesión."},401);
    const {state:stored,revision}=await loadTournament();
    const state=environment(stored);
    if (state.done) return json({error:"Este torneo está cerrado."},409);
    await setupPhotos();
    const managed = action === "organizerUpload";
    if (managed && (!scope || scope!==state.photoScope || !state.roster.some(p=>p.id===player)))
      return json({error:"Actualiza la nómina antes de cargar la foto."},409);
    if (guest || self || managed) {
      if (self && !await currentPlayer(request,state.photoScope)) return json({error:"Inicia sesión."},401);
      if (guest) {
        if (!state.photoScope || typeof token !== "string" || token.length !== 43) return denied();
        const row = await lookup(state.photoScope,token);
        const person = row && state.roster.find(p => p.id === row.player);
        if (!person) return denied();
        if (action === "check") return json({name:person.name,position:person.position});
      }
      if (consent !== true || typeof image !== "string" || image.length > 750000 ||
          !/^data:image\/(webp|png|jpeg);base64,/.test(image)) return json({error:"Revisa la foto y el consentimiento."},422);
      let buffer;
      try {
        const source = sharp(Buffer.from(image.split(",")[1],"base64"),{limitInputPixels:1024*1024});
        const meta = await source.metadata();
        if (!["png","jpeg","webp"].includes(meta.format) || meta.width !== 512 || meta.height !== 512) throw Error();
        buffer = await source.webp({quality:87}).toBuffer();
      } catch { return json({error:"No se pudo leer el retrato."},422); }
      if (managed) {
        const saved=await uploadByOrganizer(scope,player,version,buffer.toString("base64"));
        return saved.length ? json({ok:true}) : json({error:"La fotografía cambió. Cierra esta ventana y actualiza el panel."},409);
      }
      if (self) {
        const account = await currentPlayer(request,state.photoScope);
        if (!account || !state.roster.some(p=>p.id===account.player)) return denied();
        await replacePortrait(state.photoScope,account.player,buffer.toString("base64"));
        return json({ok:true});
      }
      return (await submit(state.photoScope,token,buffer.toString("base64"))).length ? json({ok:true}) : denied();
    }
    const stale = () => json({error:"La nómina o la foto cambió. Actualiza el panel."},409);
    if (action === "initialize" && state.roster.length && !state.photoScope) {
      return await saveTournament(revision,saveEnvironment(stored,{...state,photoScope:randomUUID()})) ? json({ok:true}) : stale();
    }
    if (!scope || scope !== state.photoScope) return stale();
    if (action === "batch" && state.roster.length) {
      const created = await inviteMissing(scope,state.roster);
      return json({created:created.length});
    }
    if (!state.roster.some(p => p.id === player)) return stale();
    let result;
    if (action === "invite") result = await invite(scope,player,version);
    else if (action==="remove") result = await removePortrait(scope,player,version);
    else return json({error:"Acción inválida."},400);
    return result.length ? json({ok:true}) : stale();
  } catch { return failed(); }
}
