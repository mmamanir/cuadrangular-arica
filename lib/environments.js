import { applyCommand, emptyDraw, DrawError } from "./tournament.js";

import { directoryFor, matchRoster } from "./player-registry.js";

export function selectDraw(state, practice) {
  const { rehearsal, directory, ...official } = state;
  if (!practice) return official;
  return { ...emptyDraw(), ...rehearsal, roster:state.roster, photoScope:state.photoScope };
}

export function executeDraw(state, practice, command, randomIndex, scope) {
  if (command.type === "import") {
    const next = applyCommand(selectDraw(state,false),command,randomIndex);
    const plan = matchRoster(directoryFor(state,scope),command.rows,command.choices,command.reviewAll);
    if (plan.pending.length) throw new DrawError("Confirma las fichas de los jugadores.");
    // Assign permanent IDs after calculating pots using the Excel row order.
    next.roster = next.roster.map(p=>({...p,id:plan.ids[p.id-1]}));
    return {...next,directory:plan.directory,photoScope:plan.directory.scope};
  }
  const current = selectDraw(state,practice);
  if (command.type === "reset") {
    if (!practice) throw new DrawError("Solo puedes reiniciar el ensayo.");
    return {...state,rehearsal:undefined};
  }
  if (command.type === "undo" && state.roster.length && !current.picks.length) {
    if (practice || command.confirmScope !== state.photoScope || !command.confirmRemoval)
      throw new DrawError("Confirma la eliminación de la nómina desde el torneo oficial.");
    return {...emptyDraw(),directory:directoryFor(state,scope)};
  }
  const next = applyCommand(current,command,randomIndex);
  if (practice) return {...state,rehearsal:next};
  return {...next,directory:state.directory,photoScope:state.photoScope,rehearsal:state.rehearsal};
}
