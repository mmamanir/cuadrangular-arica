import { activeRows } from "../../../lib/player-registry.js";
import { NextResponse } from "next/server";
import { getAuth } from "../../../lib/auth.js";
import { loadTournament } from "../../../lib/database.js";
import { photos,withPhotos } from "../../../lib/photos.js";
import { publicDraw } from "../../../lib/tournament.js";
import { revealCode,authenticate,COOKIE,currentPlayer,generateAccounts,listAccounts,logout,SESSION_SECONDS } from "../../../lib/accounts.js";

export const dynamic="force-dynamic";
const json=(data,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const admin=request=>getAuth().api.getSession({headers:request.headers});
const failed=()=>json({error:"No se pudo acceder a los usuarios."},503);
const forbidden=()=>json({error:"Inicia sesión para continuar."},401);

export async function GET(request) {
  try {
    const {state}=await loadTournament();
    const scope=state.photoScope;
    if(new URL(request.url).searchParams.has("admin")) {
      if (!await admin(request)) return forbidden();
      return json({scope,accounts:scope ? activeRows(state,await listAccounts(scope)) : []});
    }
    const account=await currentPlayer(request,scope);
    const person=account && state.roster.find(p=>p.id===account.player);
    if (!person) return forbidden();
    const portrait=(await photos(scope,true)).find(r=>r.player===person.id);
    const photo=portrait && portrait.status!=="open" ? {status:portrait.status,src:"/api/photos?image="+portrait.version} : null;
    const draw=await withPhotos(publicDraw(state),scope);
    return json({name:person.name,position:person.position,id:person.id,photo,draw});
  } catch {return failed();}
}

export async function POST(request) {
  try {
    if(request.headers.get("origin")!==new URL(process.env.BETTER_AUTH_URL || request.url).origin ||
      !request.headers.get("content-type")?.startsWith("application/json")) return json({error:"Solicitud inválida."},403);
    const {action,username,password,scope,player}=await request.json();
    const {state}=await loadTournament();
    if(action==="login" || action==="logout") {
      let token="";
      if(action==="login") {
        if(!state.photoScope || typeof username!=="string" || typeof password!=="string" || username.length>100 || password.length>100)
          return forbidden();
        token=await authenticate(state.photoScope,username.trim().toLowerCase(),password.trim(),state.roster);
        if(!token) return json({error:"Revisa el usuario y la clave. Tras varios intentos, espera cinco minutos."},401);
      } else await logout(request,state.photoScope);
      const response=json({ok:true});
      response.cookies.set(COOKIE,token,{httpOnly:true,sameSite:"lax",path:"/",secure:request.headers.get("origin").startsWith("https:"),maxAge:token?SESSION_SECONDS:0});
      return response;
    }
    if(!await admin(request)) return forbidden();
    if(!scope || scope!==state.photoScope) return json({error:"Actualiza la nómina antes de generar cuentas."},409);
    if(action==="reveal" && state.roster.some(p=>p.id===player)) {
      const code=await revealCode(scope,player);
      return code ? json({password:code}) : json({error:"No se puede consultar esta clave. Renuévala para poder compartirla."},409);
    }
    if(action!=="generate" && !(action==="reset" && state.roster.some(p=>p.id===player))) return json({error:"Acción inválida."},400);
    const created=await generateAccounts(state,action==="reset"?player:null);
    return json({accounts:activeRows(state,await listAccounts(scope)),count:created.length});
  } catch {return failed();}
}
