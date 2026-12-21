import { rollCardStats } from "./player-card.js";
import { finalSummary } from "./team-stats.js";
import { timeErrors } from "./schedule.js";

export const POSITIONS = [
  { id: "arquero", label: "Arquero", count: 1 },
  { id: "defensa", label: "Defensa", count: 4 },
  { id: "medio", label: "Mediocampista", count: 4 },
  { id: "delantero", label: "Delantero", count: 2 },
];

export const COLORS = [
  { id: "rojo", label: "Rojo", hex: "#dc5360" },
  { id: "verde", label: "Verde", hex: "#61d49b" },
  { id: "azul", label: "Azul", hex: "#5897f9" },
  { id: "negro", label: "Negro", hex: "#a0aebb" },
];

export const TEAM_IDS = [1, 2, 3, 4];
export const TOTAL = 44;
export const WHEEL_SPIN_MS = 3150;
export const WHEEL_STOP_MS = 720;
export const WHEEL_CARD_MS = 2750;
export const WHEEL_PLAYBACK_MS = WHEEL_SPIN_MS + WHEEL_STOP_MS + WHEEL_CARD_MS;
export const LAST_PLACE_MS = 1250 + WHEEL_CARD_MS;
export const BATCH_STEP_MS = 300;
export const BATCH_HOLD_MS = 2000;

export const SLOTS = POSITIONS.flatMap(({ id, count }) =>
  Array.from({ length: count }, (_, pot) =>
    TEAM_IDS.map((team) => ({ position: id, pot: pot + 1, team })),
  ).flat(),
);

export class DrawError extends Error {}

export const positionLabel = (id) => POSITIONS.find((p) => p.id === id)?.label;
export const colorLabel = (id) => COLORS.find((color) => color.id === id)?.label;
export const teamName = (state, team) =>
  state.colors[team] ? `Equipo ${colorLabel(state.colors[team]).toLowerCase()}` : `Equipo ${team}`;

export function emptyDraw() {
  return { roster: [], picks: [], colors: {}, pairings: [], times: [], matches: [], done: false, history: [], closing:null };
}

export function ageField(age) {
  if (age == null || age === "") return {};
  if (!Number.isInteger(age) || age < 1 || age > 120) {
    throw new DrawError("La edad debe ser un entero entre 1 y 120 o quedar en blanco.");
  }
  return {age};
}

export function prepareRoster(rows) {
  if (!Array.isArray(rows) || rows.length !== TOTAL) {
    throw new DrawError("La nómina debe tener exactamente 44 jugadores.");
  }
  const prepared = rows.map(({ name, position, level, age }, index) => {
    name = typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";
    if (!name || name.length > 80) throw new DrawError(`Fila de jugador ${index + 1}: escribe un nombre de hasta 80 caracteres.`);
    if (!positionLabel(position)) throw new DrawError(`Fila de jugador ${index + 1}: revisa la posición.`);
    if (!Number.isInteger(level) || level < 1 || level > 10) {
      throw new DrawError(`Fila de jugador ${index + 1}: el nivel debe ser un entero del 1 al 10.`);
    }
    return { id: index + 1, name, position, level, ...ageField(age) };
  });

  return POSITIONS.flatMap(({ id, count, label }) => {
    const group = prepared.filter((player) => player.position === id);
    if (group.length !== count * 4) throw new DrawError(`La posición ${label} debe tener ${count * 4} jugadores.`);
    return group
      .sort((a, b) => b.level - a.level || (a.age ?? Infinity) - (b.age ?? Infinity) || a.id - b.id)
      .map((player, index) => ({ ...player, pot: Math.floor(index / 4) + 1 }));
  });
}

export function makeDraw(rows) {
  return { ...emptyDraw(), roster: prepareRoster(rows) };
}

export function stageOf(state) {
  if (!(state.roster?.length ?? state.rosterCount)) return "roster";
  if (state.picks.length < TOTAL) return "players";
  if (Object.keys(state.colors).length < 4) return "colors";
  if (!state.pairings.length) return "pairings";
  if (!state.times.length) return "schedule";
  return "results";
}

export function availableSlots(state) {
  return SLOTS.filter(slot => !state.picks.some(p =>
    p.position === slot.position && p.pot === slot.pot && p.team === slot.team));
}

// Once a wheel picks out of pot order, packs resume at the first vacant slot.
export function nextSlot(state) {
  const first = availableSlots(state)[0];
  return first && slotForPlayer(state,first);
}

export function slotForPlayer(state, player) {
  const slots = availableSlots(state).filter(slot =>
    slot.position === player.position && slot.pot === player.pot);
  const size = team => state.picks.filter(p => p.team === team).length;
  return slots.sort((a,b) => size(a.team) - size(b.team))[0];
}

export function eligibleForSlot(state) {
  const slot = nextSlot(state);
  if (!slot) return [];
  const picked = new Set(state.picks.map((pick) => pick.id));
  const wheel = drawPresentation(state.presentation) === "wheel";
  return state.roster.filter((player) =>
    player.position === slot.position && (wheel || player.pot === slot.pot) && !picked.has(player.id),
  );
}

// Old draws saved the individual presentation as "drum".
export function drawPresentation(mode) {
  return mode === "wheel" || mode === "drum" ? "wheel" : "packs";
}

export function wheelPool(state, index = state.picks.length) {
  if (!state.roster) return [];
  return eligibleForSlot({...state,presentation:"wheel",picks:state.picks.slice(0,index)})
    .map(({id,name})=>({id,name}));
}

export function availableColors(state) {
  return COLORS.filter((color) => !Object.values(state.colors).includes(color.id));
}

export function fixtureTeams(state, matchIndex) {
  if (matchIndex < 2) return state.pairings[matchIndex] ?? [];
  if (!state.matches[0] || !state.matches[1]) return [];
  if (matchIndex === 3) return state.matches.slice(0, 2).map((match) => match.winner);
  return state.pairings.map((pair, index) => pair.find((team) => team !== state.matches[index].winner));
}

function shuffled(items, randomIndex) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = randomIndex(index + 1);
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function requireStage(state, expected) {
  if (stageOf(state) !== expected) throw new DrawError("Completa la etapa anterior antes de continuar.");
}

export function applyCommand(state, command, randomIndex, candidates = eligibleForSlot) {
  if (command.type==="finishBatch") {
    requireStage(state,"colors");
    if (state.batchStart==null || typeof state.closing!=="number") throw new DrawError("La tanda ya terminó.");
    return {...state,batchStart:undefined,closing:Math.min(Date.now(),state.closing)};
  }
  if (["skipShow","startColors"].includes(command.type)) {
    requireStage(state,"colors");
    if (Object.keys(state.colors).length) throw new DrawError("Las camisetas ya se están asignando.");
    return {...state,closing:command.type==="skipShow" ? "summary" : "colors"};
  }
  if (command.type === "presentation") {
    requireStage(state,"players");
    if (!["packs","wheel","drum"].includes(command.mode)) throw new DrawError("Presentación desconocida.");
    const updated={...state,presentation:drawPresentation(command.mode)};
    if (updated.presentation==="wheel" && wheelPool(updated).length===1) {
      return applyCommand(updated,{type:"pick"},randomIndex,candidates);
    }
    return updated;
  }
  if (command.type === "undo") {
    if (!state.history.length) throw new DrawError("Todavía no hay una acción que deshacer.");
    return { ...state.history.at(-1), ...(state.presentation && {presentation:state.presentation}), history: state.history.slice(0, -1) };
  }
  if (state.done) throw new DrawError("El torneo está cerrado. Deshaz el cierre para editar.");
  if (command.type === "pickBatch") {
    requireStage(state, "players");
    if (drawPresentation(state.presentation) === "wheel") throw new DrawError("La ruleta sortea un jugador por giro.");
    if (command.count !== 10 && command.count !== "all") throw new DrawError("Cantidad de jugadores inválida.");
    const start = state.picks.length;
    const end = command.count === "all" ? TOTAL : Math.min(start + 10, TOTAL);
    // Keep the ordinary pot rules and individual undo history, then commit once.
    let result = state;
    while (result.picks.length < end) {
      result = applyCommand(result, { type: "pick" }, randomIndex, candidates);
    }
    if (end===TOTAL) result.closing=Date.now()+BATCH_STEP_MS*(end-start)+BATCH_HOLD_MS;
    return { ...result, batchStart: start };
  }
  const { history, ...current } = state;
  const next = structuredClone(current);

  switch (command.type) {
    case "import":
      requireStage(state, "roster");
      next.roster = prepareRoster(command.rows);
      break;
    case "pick": {
      requireStage(state, "players");
      delete next.batchStart;
      const options = candidates(state);
      if (Object.hasOwn(command,"id")) throw new DrawError("La asignación de jugadores es aleatoria.");
      const player = options[randomIndex(options.length)];
      if (!player) throw new DrawError("Ese jugador no está disponible en este bombo.");
      next.picks.push({
        ...player,
        ...slotForPlayer(state,player),
        ...(drawPresentation(state.presentation) === "wheel" && {presentation:"wheel"}),
        cardSeed: randomIndex(0x40000000),
        cardStats: player.cardStats ?? rollCardStats(player.position, player.level, randomIndex),
      });
      // Save both cards in the same revision and undo the whole spin together.
      if (drawPresentation(state.presentation) === "wheel" && wheelPool(state).length === 2) {
        const last = applyCommand({...next,history:[]},{type:"pick"},randomIndex,candidates);
        next.picks = last.picks;
      }
      if (next.picks.length===TOTAL) {
        const wheel=drawPresentation(state.presentation)==="wheel";
        const delay=wheel ? (next.picks.length-state.picks.length===2 ? WHEEL_PLAYBACK_MS + LAST_PLACE_MS : LAST_PLACE_MS) : 0;
        next.closing=Date.now()+delay;
      }
      break;
    }
    case "swapPlayers": {
      if (state.picks.length !== TOTAL) throw new DrawError("Completa el reparto antes de intercambiar jugadores.");
      const first = next.picks.find(player => player.id === command.first);
      const second = next.picks.find(player => player.id === command.second);
      if (!first || !second || first.team === second.team || first.position !== second.position || first.pot !== second.pot) {
        throw new DrawError("Elige jugadores de equipos distintos con la misma posición y bombo.");
      }
      [first.team, second.team] = [second.team, first.team];
      delete next.batchStart;
      break;
    }
    case "color": {
      requireStage(state, "colors");
      const available = availableColors(state);
      const color = command.color == null ? available[randomIndex(available.length)] : available.find((c) => c.id === command.color);
      if (!color) throw new DrawError("Ese color ya está asignado o no existe.");
      next.colors[Object.keys(state.colors).length + 1] = color.id;
      break;
    }
    case "pairings": {
      requireStage(state, "pairings");
      const teams = command.teams ?? shuffled(TEAM_IDS, randomIndex);
      if (!Array.isArray(teams) || teams.length !== 4 || new Set(teams).size !== 4 || teams.some((team) => !TEAM_IDS.includes(team))) {
        throw new DrawError("Selecciona los cuatro equipos, una vez cada uno.");
      }
      next.pairings = [teams.slice(0, 2), teams.slice(2)];
      break;
    }
    case "reschedule":
    case "schedule": {
      requireStage(state, command.type === "reschedule" ? "results" : "schedule");
      const { times, swap } = command;
      if (!Array.isArray(times) || times.length !== 4) throw new DrawError("Ingresa los cuatro horarios.");
      const error = timeErrors(times).find(Boolean);
      if (error) throw new DrawError(error);
      if (command.type === "schedule" && swap === true) next.pairings.reverse();
      next.times = times;
      break;
    }
    case "score": {
      requireStage(state, "results");
      const { index, home, away, winner } = command;
      if (!Number.isInteger(index) || index < 0 || index > 3) throw new DrawError("Partido inválido.");
      if (index < 2 && (state.matches[2] || state.matches[3])) {
        throw new DrawError("Deshaz los resultados de la fase final antes de editar una semifinal.");
      }
      const teams = fixtureTeams(state, index);
      if (teams.length !== 2) throw new DrawError("Registra las dos semifinales primero.");
      if (![home, away].every((score) => Number.isInteger(score) && score >= 0 && score <= 99)) {
        throw new DrawError("Ingresa dos marcadores enteros entre 0 y 99.");
      }
      const decidedWinner = home === away ? winner : teams[home > away ? 0 : 1];
      if (!teams.includes(decidedWinner)) throw new DrawError("Indica quién ganó el desempate.");
      next.matches[index] = { home, away, winner: decidedWinner };
      break;
    }
    case "finish":
      if (![0, 1, 2, 3].every((index) => state.matches[index])) throw new DrawError("Faltan resultados por registrar.");
      next.done = true;
      break;
    default:
      throw new DrawError("Acción desconocida.");
  }

  return { ...next, history: [...history.slice(-14), current] };
}

export function publicDraw(state) {
  const presentation=drawPresentation(state.presentation);
  return {
    presentation,
    closing:state.closing,
    ...(presentation==="wheel" && {wheelPool:wheelPool(state)}),
    batchStart: state.batchStart,
    rosterCount: state.roster.length,
    summary: finalSummary(state.picks,TEAM_IDS,TOTAL),
    picks: state.picks.map(({ id, name, cardName, position, pot, team, cardSeed, cardStats, presentation },index) =>
      ({ id, name, cardName, position, pot, team, cardSeed, cardStats,
        ...(drawPresentation(presentation)==="wheel" && {presentation:"wheel",wheelPool:wheelPool(state,index)}) })),
    colors: state.colors,
    pairings: state.pairings,
    times: state.times,
    matches: state.matches,
    done: state.done,
  };
}
