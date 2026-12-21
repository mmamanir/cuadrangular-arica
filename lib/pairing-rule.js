import { availableSlots, eligibleForSlot, slotForPlayer, TEAM_IDS } from "./tournament.js";

function normalized(name) {
  return name.normalize("NFD").replace(/\p{M}/gu,"").trim().replace(/\s+/g," ").toLowerCase();
}

export function pairSettings(state,pair) {
  const references = ["Andrés Ignacio Mamani Rivas","Miguel Mamani Rivas"];
  const legacy = ["Andrés Mamani","Miguel Mamani"];
  const suggested = references.map((name,index)=>{
    const find=value=>state.roster.filter(player=>normalized(player.name)===normalized(value));
    let matches=find(name);
    if (!matches.length) matches=find(legacy[index]);
    return matches.length===1 ? matches[0].id : null;
  });
  return {active:pair ?? null,suggested,references};
}

// prepareRoster keeps each position in groups of four. Preserve that order
// so disabling the rule before the first pick restores the original pots.
export function rosterForPair(state,ids) {
  if (state.picks.length) return state.roster;
  const roster=state.pair ? state.roster.map((player,i)=>({...player,pot:
    1+Math.floor((i-state.roster.findIndex(p=>p.position===player.position))/TEAM_IDS.length)
  })) : state.roster;
  if (!Array.isArray(ids) || ids.length!==2 || ids[0]===ids[1]) return roster;
  const players=roster.filter(p=>ids.includes(p.id));
  const [a,b]=players;
  if (!a || !b || a.position!==b.position || a.pot!==b.pot) return roster;
  const neighbors=roster.filter(p=>p.position===a.position && Math.abs(p.pot-a.pot)===1);
  const swaps=players.flatMap(player=>neighbors.map(other=>({
    player,other,levelGap:Math.abs(player.level-other.level),
    ageGap:player.age && other.age ? Math.abs(player.age-other.age) : Infinity,
  })));
  const best=swaps.sort((x,y)=>x.levelGap-y.levelGap || x.ageGap-y.ageGap)[0];
  if (!best) return roster;
  return roster.map(p=>{
    if (p===best.player) return {...p,pot:best.other.pot};
    if (p===best.other) return {...p,pot:best.player.pot};
    return p;
  });
}

export function canPair(state,ids) {
  if (!Array.isArray(ids) || ids.length!==2 || ids[0]===ids[1]) return false;
  const [first,second]=ids.map(id=>state.roster.find(player=>player.id===id));
  if (!first || !second || (first.position===second.position && first.pot===second.pot)) return false;
  const remaining=availableSlots(state);
  return TEAM_IDS.some(team=>[first,second].every(player=>{
    const assigned=state.picks.find(pick=>pick.id===player.id);
    if (assigned) return assigned.team===team;
    return remaining.some(slot=>slot.team===team && slot.position===player.position && slot.pot===player.pot);
  }));
}

export function pairCandidates(state,ids) {
  const candidates=eligibleForSlot(state);
  if (!ids) return candidates;
  return candidates.filter(player=>canPair({...state,picks:[...state.picks,{...player,...slotForPlayer(state,player)}]},ids));
}
