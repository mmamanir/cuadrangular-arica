import { withPhotos, revokeInvitations, photos } from "../../../lib/photos.js";
import { randomUUID, randomInt } from "node:crypto";
import { getAuth } from "../../../lib/auth.js";
import { loadTournament, saveTournament, StoreUnavailable } from "../../../lib/database.js";
import { executeDraw, selectDraw } from "../../../lib/environments.js";
import { directoryFor, matchRoster } from "../../../lib/player-registry.js";
import { closeSessions, listAccounts } from "../../../lib/accounts.js";
import { DrawError, publicDraw } from "../../../lib/tournament.js";
import { readRoster } from "../../../lib/workbook.js";

export const dynamic = "force-dynamic";
const json = (data, status = 200) => Response.json(data, {
  status, headers: { "Cache-Control": "no-store" },
});

function failure(error) {
  if (error instanceof DrawError) return json({ error: error.message }, 422);
  if (error instanceof StoreUnavailable) return json({ error: error.message }, 503);
  console.error("Error en sorteo", error);
  return json({ error: "El sorteo no está disponible. Revisa la configuración de la base de datos." }, 503);
}

function practiceMode(request) {
  const value = new URL(request.url).searchParams.get("mode");
  if (value && !["practice","official"].includes(value)) throw new DrawError("Ambiente inválido.");
  return value === "practice";
}

export async function GET(request) {
  try {
    const privateView = new URL(request.url).searchParams.get("organizer") === "1";
    if (privateView && !await getAuth().api.getSession({ headers: request.headers })) {
      return json({ error: "Inicia sesión para organizar el sorteo." }, 401);
    }
    const { state:stored, revision } = await loadTournament();
    const practice = practiceMode(request);
    const state = selectDraw(stored,practice);
    return json({ revision, state: await withPhotos(privateView ? { ...state, history: state.history.length } : publicDraw(state),state.photoScope,practice) });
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
    if (!await getAuth().api.getSession({ headers: request.headers })) {
      return json({ error: "Inicia sesión para editar el sorteo." }, 401);
    }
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
    const current = await loadTournament();
    if (current.revision !== revision) return json({ error: "El sorteo cambió. Se actualizó el tablero. Intenta de nuevo." }, 409);
    const practice = practiceMode(request);
    const scope = randomUUID();
    let summary;
    if (command.type==="import" && !current.state.roster.length) {
      const directory=directoryFor(current.state,scope);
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
    const next = executeDraw(current.state,practice,command,randomInt,scope);
    if (!await saveTournament(revision, next)) {
      return json({ error: "El sorteo cambió. Se actualizó el tablero. Intenta de nuevo." }, 409);
    }
    if (!next.roster.length && current.state.photoScope) await Promise.all([revokeInvitations(current.state.photoScope),closeSessions(current.state.photoScope)]);
    const view = selectDraw(next,practice);
    return json({ revision: revision + 1, summary, state: await withPhotos({ ...view, history: view.history.length },view.photoScope,practice) });
  } catch (error) {
    return failure(error);
  }
}
