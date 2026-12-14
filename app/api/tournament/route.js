import { randomInt } from "node:crypto";
import { getAuth } from "../../../lib/auth.js";
import { loadTournament, saveTournament, StoreUnavailable } from "../../../lib/database.js";
import { applyCommand, DrawError, publicDraw } from "../../../lib/tournament.js";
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

export async function GET(request) {
  try {
    const privateView = new URL(request.url).searchParams.get("organizer") === "1";
    if (privateView && !await getAuth().api.getSession({ headers: request.headers })) {
      return json({ error: "Inicia sesión para organizar el sorteo." }, 401);
    }
    const { state, revision } = await loadTournament();
    return json({ revision, state: privateView ? { ...state, history: state.history.length } : publicDraw(state) });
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
        command = { type: "import", rows: await readRoster(form.get("file")) };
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
    const next = applyCommand(current.state, command, randomInt);
    if (!await saveTournament(revision, next)) {
      return json({ error: "El sorteo cambió. Se actualizó el tablero. Intenta de nuevo." }, 409);
    }
    return json({ revision: revision + 1, state: { ...next, history: next.history.length } });
  } catch (error) {
    return failure(error);
  }
}
