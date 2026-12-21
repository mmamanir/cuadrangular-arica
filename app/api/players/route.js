import { validName,saveEnvironment,environment } from "../../../lib/environments.js";
import { currentEvent } from "../../../lib/events.js";
import { isPractice } from "../../../lib/player-mode.js";
import { activeRows } from "../../../lib/player-registry.js";
import { NextResponse } from "next/server";
import { getAuth } from "../../../lib/auth.js";
import { loadTournament,saveTournament } from "../../../lib/database.js";
import { photos,withPhotos } from "../../../lib/photos.js";
import { publicDraw } from "../../../lib/tournament.js";
import { revealCode,authenticate,authenticateLink,createAccessLink,playerCookie,currentPlayer,generateAccounts,listAccounts,logout,SESSION_SECONDS } from "../../../lib/accounts.js";

export const dynamic="force-dynamic";
const json=(data,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const admin=request=>getAuth().api.getSession({headers:request.headers});
const failed=()=>json({error:"No se pudo acceder a los usuarios."},503);
const forbidden=()=>json({error:"Inicia sesión para continuar."},401);

export async function GET(request) {
  try {
    const {state:stored,revision}=await loadTournament();
    const practice=isPractice(request);
    const state=environment(stored,practice);
    const scope=state.photoScope;
    if(new URL(request.url).searchParams.has("admin")) {
      if (!await admin(request)) return forbidden();
      return json({scope,accounts:scope ? activeRows(state,await listAccounts(scope)) : []});
    }
    const account=await currentPlayer(request,scope);
    const person=account && state.roster.find(p=>p.id===account.player);
    if (!person) return forbidden();
    const portrait=(await photos(scope,true)).find(r=>r.player===person.id);
    const photo=portrait && portrait.status!=="open" ? {status:portrait.status,src:"/api/photos?image="+portrait.version+(practice?"&practice=1":"")} : null;
    const draw=await withPhotos(publicDraw(state),scope,practice);
    if(!practice) draw.event=currentEvent(stored);
    return json({name:person.name,position:person.position,id:person.id,photo,draw,practice:Boolean(practice),requestedName:state.nameRequests?.[person.id]});
  } catch {return failed();}
}

export async function POST(request) {
  try {
    if(request.headers.get("origin")!==new URL(process.env.BETTER_AUTH_URL || request.url).origin ||
      !request.headers.get("content-type")?.startsWith("application/json")) return json({error:"Solicitud inválida."},403);
    const {action,username,password,scope,player,link,name}=await request.json();
    const {state:stored,revision}=await loadTournament();
    const practice=isPractice(request);
    const state=environment(stored,practice);
    if(action==="login" || action==="loginLink" || action==="logout") {
      let token="";
      if(action==="loginLink") {
        token=await authenticateLink(state.photoScope,link,state.roster);
        if(!token) return json({error:"Este enlace venció o ya no es válido. Pide otro al organizador o ingresa con tu usuario y clave."},401);
      } else if(action==="login") {
        if(!state.photoScope || typeof username!=="string" || typeof password!=="string" || username.length>100 || password.length>100)
          return forbidden();
        token=await authenticate(state.photoScope,username.trim().toLowerCase(),password.trim(),state.roster);
        if(!token) return json({error:"Revisa el usuario y la clave. Tras varios intentos, espera cinco minutos."},401);
      } else await logout(request,state.photoScope);
      const response=json({ok:true});
      response.cookies.set(playerCookie(request),token,{httpOnly:true,sameSite:"lax",path:"/",secure:request.headers.get("origin").startsWith("https:"),maxAge:token?SESSION_SECONDS:0});
      return response;
    }
    if(action==="requestName"){
      if (!practice && state.done) return json({error:"Este torneo está cerrado."},409);
      const account=await currentPlayer(request,state.photoScope);
      if(!account || !state.roster.some(p=>p.id===account.player)) return forbidden();
      let value;
      try {value=validName(name)} catch(e){return json({error:e.message},422)}
      const next={...state,nameRequests:{...state.nameRequests,[account.player]:value}};
      return await saveTournament(revision,saveEnvironment(stored,practice,next)) ? json({ok:true}) : json({error:"El sorteo cambió. Intenta nuevamente."},409);
    }
    if(!await admin(request)) return forbidden();
    if(!scope || scope!==state.photoScope) return json({error:"Actualiza la nómina antes de generar cuentas."},409);
    if(action==="invite" && state.roster.some(p=>p.id===player)) {
      const access=await createAccessLink(scope,player);
      return access ? json({link:access}) : json({error:"Primero genera el usuario del jugador."},409);
    }
    if(action==="reveal" && state.roster.some(p=>p.id===player)) {
      const code=await revealCode(scope,player);
      return code ? json({password:code}) : json({error:"No se puede consultar esta clave. Renuévala para poder compartirla."},409);
    }
    if(action!=="generate" && !(action==="reset" && state.roster.some(p=>p.id===player))) return json({error:"Acción inválida."},400);
    const created=await generateAccounts(state,action==="reset"?player:null);
    return json({accounts:activeRows(state,await listAccounts(scope)),count:created.length});
  } catch {return failed();}
}
