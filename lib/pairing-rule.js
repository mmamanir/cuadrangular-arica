import { eligibleForSlot, SLOTS, TEAM_IDS } from "./tournament.js";

function normalized(name) {
  return name.normalize("NFD").replace(/\p{M}/gu,"").trim().replace(/\s+/g," ").toLowerCase();
}

export function pairSettings(state,pair) {
  const references = ["Andrés Mamani","Miguel Mamani"];
  const suggested = references.map(name=>{
    const matches=state.roster.filter(player=>normalized(player.name)===normalized(name));
    return matches.length===1 ? matches[0].id : null;
  });
  return {active:pair ?? null,suggested,references};
}

export function canPair(state,ids) {
  if (!Array.isArray(ids) || ids.length!==2 || ids[0]===ids[1]) return false;
  const [first,second]=ids.map(id=>state.roster.find(player=>player.id===id));
  if (!first || !second || (first.position===second.position && first.pot===second.pot)) return false;
  const remaining=SLOTS.slice(state.picks.length);
  return TEAM_IDS.some(team=>[first,second].every(player=>{
    const assigned=state.picks.find(pick=>pick.id===player.id);
    if (assigned) return assigned.team===team;
    return remaining.some(slot=>slot.team===team && slot.position===player.position && slot.pot===player.pot);
  }));
}

export function pairCandidates(state,ids) {
  const candidates=eligibleForSlot(state);
  if (!ids) return candidates;
  const slot=SLOTS[state.picks.length];
  return candidates.filter(player=>canPair({...state,picks:[...state.picks,{...player,...slot}]},ids));
}
