import { availableSlots, eligibleForSlot, slotForPlayer, TEAM_IDS } from "./tournament.js";

function normalized(name) {
  return name.normalize("NFD").replace(/\p{M}/gu,"").trim().replace(/\s+/g," ").toLowerCase();
}

export function pairSettings(state,pair) {
  const references = ["Andrés Ignacio Mamani Rivas","Miguel Mamani Rivas","Héctor Saavedra Jofre","Moisés Octavio Romero Huancas"];
  const short = ["Andrés Mamani","Miguel Mamani","Héctor Saavedra","Moisés"];
  const suggested = references.map((name,index)=>{
    const eligible=state.roster.filter(p=>index!==2 || p.position==="arquero");
    let matches=eligible.filter(p=>normalized(p.name)===normalized(name));
    if (!matches.length) matches=eligible.filter(p=>{
      const value=normalized(p.name);
      return (index===3 ? value.split(" ")[0] : value)===normalized(short[index]);
    });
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
  if (!Array.isArray(ids) || ![2,4].includes(ids.length) || ids[0]===ids[1]) return roster;
  const players=roster.filter(p=>ids.slice(0,2).includes(p.id));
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
  // Older draws store just the original two IDs. New settings add a keeper
  // in slot 3 and a player who must be on another team in slot 4.
  if (!Array.isArray(ids) || ![2,4].includes(ids.length) || new Set(ids).size!==ids.length) return false;
  const players=ids.map(id=>state.roster.find(p=>p.id===id));
  if (players.some(p=>!p) || (ids.length===4 && players[2].position!=="arquero")) return false;
  const group=players.slice(0,3);
  const excluded=players[3];
  if (new Set(group.map(p=>p.position+":"+p.pot)).size!==group.length) return false;
  const remaining=availableSlots(state);
  function fits(player,team) {
    const assigned=state.picks.find(p=>p.id===player.id);
    if (assigned) return assigned.team===team;
    return remaining.some(s=>s.team===team && s.position===player.position && s.pot===player.pot);
  }
  return TEAM_IDS.some(team=>group.every(p=>fits(p,team)) &&
    (!excluded || TEAM_IDS.some(other=>other!==team && fits(excluded,other))));
}

export function pairCandidates(state,ids) {
  const candidates=eligibleForSlot(state);
  if (!ids) return candidates;
  return candidates.filter(player=>canPair({...state,picks:[...state.picks,{...player,...slotForPlayer(state,player)}]},ids));
}
