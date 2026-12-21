import { withPhotos, revokeInvitations, photos } from "../../../lib/photos.js";
import { randomUUID, randomInt } from "node:crypto";
import { getAuth } from "../../../lib/auth.js";
import { loadTournament, saveTournament, StoreUnavailable } from "../../../lib/database.js";
import { AdministratorRequired, environment, executeDraw, selectDraw } from "../../../lib/environments.js";
import { directoryFor, matchRoster } from "../../../lib/player-registry.js";
import { closeSessions, listAccounts } from "../../../lib/accounts.js";
import { DrawError, makeDraw, prepareRoster, publicDraw } from "../../../lib/tournament.js";
import { localDemo } from "../../../lib/demo-draw.js";
import { DEMO_ROSTER } from "../../../lib/demo-roster.js";
import { pairSettings } from "../../../lib/pairing-rule.js";
import { readRoster } from "../../../lib/workbook.js";

export const dynamic = "force-dynamic";
const json = (data, status = 200) => Response.json(data, {
  status, headers: { "Cache-Control": "no-store" },
});

function failure(error) {
  if (error instanceof AdministratorRequired) return json({error:error.message},403);
  if (error instanceof DrawError) return json({ error: error.message }, 422);
  if (error instanceof StoreUnavailable) return json({ error: error.message }, 503);
  console.error("Error en sorteo", error);
  return json({ error: "El sorteo no está disponible. Revisa la configuración de la base de datos." }, 503);
}

function privileges(session) {
  const email=session?.user?.email;
  const adminEmail=process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const organizerEmail=process.env.ORGANIZER_EMAIL?.trim().toLowerCase();
  return {email,organizer:Boolean(organizerEmail && organizerEmail===email?.toLowerCase()),
    admin:Boolean(adminEmail && adminEmail!==organizerEmail && adminEmail===email?.toLowerCase())};
}

function adminPanel(request,session) {
  const requested = new URL(request.url).searchParams.get("admin") === "1";
  const {admin,organizer}=privileges(session);
  if (session && !admin && !organizer) {
    throw new AdministratorRequired("Esta cuenta no puede organizar el sorteo.");
  }
  if (requested && !admin) {
    throw new AdministratorRequired("Esta sección requiere la cuenta de administrador. Ingresa con esa cuenta para continuar.");
  }
  return requested;
}

function practiceSummary(stored) {
  const draw = selectDraw(stored,true);
  return {players:draw.roster.length, assigned:draw.picks.length, done:draw.done};
}

function dashboardDetails(view,stored,request) {
  view.practiceSummary=practiceSummary(stored);
  if (localDemo(new URL(request.url).host)) {
    const demo=makeDraw(DEMO_ROSTER);
    view.demoSettings={roster:demo.roster,pairSettings:pairSettings(demo,stored.demoPair)};
  }
}

function practiceMode(request) {
  const value = new URL(request.url).searchParams.get("mode");
  if (value && !["practice","official"].includes(value)) throw new DrawError("Ambiente inválido.");
  return value === "practice";
}

async function organizerView(state,practice,session,stored,dashboard) {
  const [accounts,rows]=state.photoScope ? await Promise.all([
    listAccounts(state.photoScope),photos(state.photoScope,true)
  ]) : [[],[]];
  const active=new Set(state.roster.map(player=>player.id));
  const photoRows=rows.filter(row=>active.has(row.player));
  const portraits=photoRows.filter(row=>row.status==="ready");
  const preparation={
    accounts:accounts.filter(row=>active.has(row.player)),
    photoRows,
    portraits:portraits.filter(row=>active.has(row.player)).map(row=>row.player)
  };
  const pair=environment(stored,practice).pair;
  const settings=dashboard ? {pairSettings:pairSettings(state,pair)} : {};
  return withPhotos({...state,...settings,history:state.history.length,isAdmin:privileges(session).admin,preparation},state.photoScope,practice,portraits);
}

export async function GET(request) {
  try {
    const params = new URL(request.url).searchParams;
    const privateView = params.get("organizer") === "1" || params.get("admin") === "1";
    const session=privateView && await getAuth().api.getSession({headers:request.headers});
    if (privateView && !session) {
      return json({ error: "Inicia sesión para organizar el sorteo." }, 401);
    }
    const dashboard = adminPanel(request,session);
    const { state:stored, revision } = await loadTournament();
    const practice = practiceMode(request);
    const state = selectDraw(stored,practice);
    const view=privateView ? await organizerView(state,practice,session,stored,dashboard) : await withPhotos(publicDraw(state),state.photoScope,practice);
    if (dashboard) dashboardDetails(view,stored,request);
    return json({revision,state:view,serverTime:Date.now()});
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request) {
  try {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(process.env.BETTER_AUTH_URL || request.url).origin) {
      return json({ error: "Origen de la solicitud inválido." }, 403);
    }
    const session=await getAuth().api.getSession({headers:request.headers});
    if (!session) {
      return json({ error: "Inicia sesión para editar el sorteo." }, 401);
    }
    const dashboard = adminPanel(request,session);
    const length = Number(request.headers.get("content-length") || 0);
    if (length > 1_100_000) return json({ error: "El archivo es demasiado grande." }, 413);
    let revision, command;
    try {
      if (request.headers.get("content-type")?.startsWith("multipart/form-data")) {
        const form = await request.formData();
        revision = Number(form.get("revision"));
        command = { type: "import", rows: await readRoster(form.get("file")),
          choices:JSON.parse(form.get("choices") || "{}"), reviewAll:form.get("reviewAll")==="1" };
      } else {
        const data = await request.json();
        ({ revision, command } = data);
        if (command?.type === "import") throw new DrawError("Usa el importador de Excel para cargar la nómina.");
      }
    } catch (error) {
      if (error instanceof DrawError) throw error;
      return json({ error: "La solicitud no se pudo leer." }, 400);
    }
    if (!Number.isInteger(revision) || revision < 0 || typeof command?.type !== "string") {
      return json({ error: "La solicitud es incompleta." }, 400);
    }
    if (command.type==="configureDemoPair" && (!dashboard || !localDemo(new URL(request.url).host))) return json({error:"Acceso restringido."},403);
    const current = await loadTournament();
    if (current.revision !== revision) return json({ error: "El sorteo cambió. Se actualizó el tablero. Intenta de nuevo." }, 409);
    const practice = practiceMode(request);
    const scope = randomUUID();
    let summary;
    const selected=environment(current.state,practice);
    if (command.type==="importDraft") {
      const rows=selected.entryRows ?? selected.roster;
      prepareRoster(rows);
      command={type:"import",rows,choices:command.choices,reviewAll:command.reviewAll};
    }
    if(command.type==="import" && selected.confirmed && !practice) throw new DrawError("La nómina oficial ya está confirmada.");
    if (command.type==="import") {
      const directory=directoryFor(selected,scope);
      const plan=matchRoster(directory,command.rows,command.choices,command.reviewAll);
      const accounts=await listAccounts(directory.scope);
      if (plan.pending.length) {
        return json({pending:plan.pending.map(item=>({...item,matches:item.matches.map(person=>({
          ...person,username:accounts.find(a=>a.player===person.id)?.username
        }))}))});
      }
      const portraits=await photos(directory.scope,true);
      const ids=new Set(plan.ids);
      summary={recovered:plan.recovered,added:plan.ids.length-plan.recovered,
        accounts:accounts.filter(a=>ids.has(a.player)).length,
        photos:portraits.filter(p=>ids.has(p.player) && p.status!=="open").length};
    }
    const next = executeDraw(current.state,practice,command,randomInt,scope,privileges(session));
    if (!await saveTournament(revision, next)) {
      return json({ error: "El sorteo cambió. Se actualizó el tablero. Intenta de nuevo." }, 409);
    }
    if (command.type==="delete" && selected.photoScope) await Promise.all([revokeInvitations(selected.photoScope),closeSessions(selected.photoScope)]);
    const view = await organizerView(selectDraw(next,practice),practice,session,next,dashboard);
    if (dashboard) dashboardDetails(view,next,request);
    return json({revision:revision+1,summary,state:view,serverTime:Date.now()});
  } catch (error) {
    return failure(error);
  }
}
