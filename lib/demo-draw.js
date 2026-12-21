import { DEMO_ROSTER } from "./demo-roster.js";
import { applyCommand, DrawError, eligibleForSlot, slotForPlayer, makeDraw, SLOTS } from "./tournament.js";
import { canPair, pairCandidates } from "./pairing-rule.js";

export function localDemo(host) {
  return !process.env.VERCEL && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
}

export function demoDrawIds({picked,presentation,command},pair,randomIndex) {
  if (!Array.isArray(picked) || picked.length>SLOTS.length || !["pick","pickBatch"].includes(command?.type)) {
    throw new DrawError("Solicitud de demo inválida.");
  }
  const state=makeDraw(DEMO_ROSTER);
  state.presentation="wheel";
  for (const id of picked) {
    const player=eligibleForSlot(state).find(candidate=>candidate.id===id);
    if (!player) throw new DrawError("Reinicia la demo para continuar con esta nómina.");
    state.picks.push({...player,...slotForPlayer(state,player)});
  }
  state.presentation=presentation;
  if (pair && !canPair(state,pair)) throw new DrawError("Reinicia la demo para aplicar la configuración actual.");
  const next=applyCommand(state,command,randomIndex,s=>pairCandidates(s,pair));
  return next.picks.slice(picked.length).map(player=>player.id);
}
