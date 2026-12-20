import { eventTitle } from "./event.js";
import { TEAM_IDS,POSITIONS,fixtureTeams,teamName } from "./tournament.js";

export const MATCH_LABELS=["Semifinal 1","Semifinal 2","Tercer lugar","Final"];

export function preparationLists(state) {
  const accounts=new Map(state.preparation.accounts.map(row=>[row.player,row]));
  const portraits=new Set(state.preparation.portraits);
  const players=state.roster;
  return {
    roster:players,
    accounts:players.filter(p=>accounts.has(p.id)),
    missingAccounts:players.filter(p=>!accounts.has(p.id)),
    entered:players.filter(p=>accounts.get(p.id)?.accessed),
    awaitingLogin:players.filter(p=>accounts.has(p.id) && !accounts.get(p.id).accessed),
    missingPhotos:players.filter(p=>!portraits.has(p.id)),
    names:players.filter(p=>state.nameRequests?.[p.id])
  };
}

export function teamMessage(state,practice) {
  const lines=[eventTitle,practice?"ENSAYO":"SORTEO OFICIAL"];
  if (state.picks.length<state.roster.length) lines.push(`Sorteo en curso · ${state.picks.length} de ${state.roster.length} jugadores asignados`);
  for (const team of TEAM_IDS) {
    const members=state.picks.filter(p=>p.team===team);
    lines.push("",`*${teamName(state,team)}*`);
    if (!members.length) lines.push("Sin jugadores asignados");
    for (const position of POSITIONS) {
      const names=members.filter(p=>p.position===position.id).map(p=>p.name);
      if (names.length) lines.push(`${position.label}: ${names.join(", ")}`);
    }
  }
  const fixtures=[];
  MATCH_LABELS.forEach((label,index)=>{
    const teams=fixtureTeams(state,index);
    const time=state.times[index];
    if (teams.length || time) fixtures.push([label,time,teams.map(id=>teamName(state,id)).join(" vs. ")].filter(Boolean).join(" · "));
  });
  if (fixtures.length) lines.push("","*Partidos*",...fixtures);
  return lines.join("\n");
}
