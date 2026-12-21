import { ageField, applyCommand, emptyDraw, DrawError, POSITIONS, TEAM_IDS, TOTAL } from "./tournament.js";
import { pairCandidates, canPair, rosterForPair } from "./pairing-rule.js";
import { directoryFor, matchRoster } from "./player-registry.js";
import { createHash } from "node:crypto";
import { rollCardStats } from "./player-card.js";
import { currentEvent, archives, eventCommand } from "./events.js";

// The event and stable player ID determine the card, independently of team selection.
export function rosterWithStats(draw) {
  return draw.roster.map(player=>{
    if (player.cardStats) return player;
    const bytes=createHash("sha256").update(JSON.stringify([draw.photoScope,player.id])).digest();
    let index=0;
    const cardStats=rollCardStats(player.position,player.level,limit=>bytes.readUInt32BE(4*index++)%limit);
    return {...player,cardStats};
  });
}

export function environment(state) {
  const {rehearsal,demoPair,catalog,...official}=state;
  return {...official,confirmed:official.confirmed ?? Boolean(official.roster.length)};
}

export function saveEnvironment(state,draw) {
  // Preserve legacy fields without exposing them or creating new rehearsals.
  const {catalog, demoPair, rehearsal} = state;
  return {...draw, ...(catalog && {catalog}), ...(demoPair && {demoPair}), ...(rehearsal && {rehearsal})};
}

export function selectDraw(state) {
  const {directory,pair,...draw}=environment(state);
  return draw;
}

export function validName(name) {
  const value=typeof name==="string" ? name.trim().replace(/\s+/g," ") : "";
  if (!value || value.length>80) throw new DrawError("El nombre debe tener entre 1 y 80 caracteres.");
  return value;
}

export class AdministratorRequired extends DrawError {}

export function executeDraw(state,command,randomIndex,scope,actor={}) {
  if (["newEvent","editEvent","deleteArchive"].includes(command.type)) {
    if (command.type==="deleteArchive" && !actor.admin) throw new AdministratorRequired("Acceso restringido.");
    return eventCommand(state,command,scope,actor.admin);
  }
  if (state.done && !["undo","delete","reset"].includes(command.type))
    throw new DrawError("El torneo está cerrado. Solo el administrador puede reabrirlo.");
  if (!actor.admin && ["undo","reset","delete","reschedule"].includes(command.type)) {
    throw new AdministratorRequired("Solo el administrador puede realizar esta acción en el sorteo oficial.");
  }
  const current=environment(state);
  const {directory,pair,entryRows,confirmed,nameRequests={},nameChanges=[],...draw}=current;
  const save=next=>saveEnvironment(state,next);
  if (command.type==="saveRosterDraft") {
    if (confirmed) throw new DrawError("La nómina oficial está confirmada.");
    if (!Array.isArray(command.rows) || command.rows.length>TOTAL) throw new DrawError("La nómina admite hasta 44 jugadores.");
    const counts=new Map();
    const rows=command.rows.map(row=>{
      const name=validName(row?.name);
      const position=POSITIONS.find(item=>item.id===row.position);
      if (!position || !Number.isInteger(row.level) || row.level<1 || row.level>10)
        throw new DrawError("Selecciona una posición y un nivel del 1 al 10.");
      const count=(counts.get(position.id) ?? 0)+1;
      if (count>position.count*TEAM_IDS.length) throw new DrawError("Ya están completos los cupos de "+position.label+".");
      counts.set(position.id,count);
      return {name,position:position.id,level:row.level,...ageField(row.age)};
    });
    return save({...current,entryRows:rows});
  }
  if (command.type==="configurePair") {
    if (!actor.admin) throw new AdministratorRequired("Acceso restringido.");
    const ids = command.players;
    const roster=rosterForPair(current,ids);
    if (ids !== null && (ids?.length!==4 || !canPair({...draw,roster},ids))) {
      throw new DrawError("Selecciona cuatro jugadores distintos y un arquero en la tercera ficha. Revisa los bombos y cupos disponibles para reunir al trío y separar al cuarto jugador.");
    }
    return save({...current,roster,pair:ids});
  }
  if (command.type==="import") {
    if (confirmed) throw new DrawError("La nómina oficial está confirmada.");
    const next=applyCommand(emptyDraw(),command,randomIndex);
    const plan=matchRoster(directoryFor(current,scope),command.rows,command.choices,command.reviewAll);
    if(plan.pending.length) throw new DrawError("Confirma las fichas de los jugadores.");
    next.roster=next.roster.map(p=>({...p,id:plan.ids[p.id-1]}));
    return save({...next,history:[],photoScope:plan.directory.scope,directory:plan.directory,confirmed:false});
  }
  if (!draw.roster.length) throw new DrawError("Carga primero una nómina.");
  if (command.type==="confirm") {
    if (confirmed) throw new DrawError("La nómina ya está lista.");
    return save({...current,entryRows:undefined,confirmed:true,history:[]});
  }
  if (command.type==="reset" || command.type==="delete") {
    if (command.type==="delete") {
      const next=save({...emptyDraw(),directory:directoryFor(current,scope),confirmed:false});
      next.catalog={event:{...currentEvent(state),id:scope},archives:archives(state)};
      return next;
    }
    return save({...current,...emptyDraw(),batchStart:undefined,roster:draw.roster});
  }
  if (command.type==="cardName") {
    if (!draw.roster.some(p=>p.id===command.player)) throw new DrawError("Ficha desconocida.");
    const cardName=command.name==="" ? undefined : validName(command.name);
    if (cardName?.length>42) throw new DrawError("Usa hasta 42 caracteres en la carta.");
    const edit=list=>list.map(p=>p.id===command.player ? {...p,cardName} : p);
    const update=s=>({...s,roster:edit(s.roster),picks:edit(s.picks)});
    return save({...update(current),history:draw.history.map(update)});
  }
  if (command.type==="rename" || command.type==="rejectName") {
    const person=draw.roster.find(p=>p.id===command.player);
    if (!person) throw new DrawError("Ficha desconocida.");
    const requests={...nameRequests};delete requests[person.id];
    if(command.type==="rejectName") return save({...current,nameRequests:requests});
    const name=validName(command.name);
    const rename=list=>list.map(p=>p.id===person.id?{...p,name}:p);
    const registry=directoryFor(current,scope);
    return save({...current,roster:rename(draw.roster),picks:rename(draw.picks),
      history:draw.history.map(snapshot=>({...snapshot,roster:rename(snapshot.roster),picks:rename(snapshot.picks)})),
      directory:{...registry,people:rename(registry.people)},nameRequests:requests,
      nameChanges:[...nameChanges,{player:person.id,from:person.name,to:name,by:actor.email,at:new Date().toISOString()}]});
  }
  if (!confirmed) throw new DrawError("Confirma la nómina oficial antes de sortear.");
  if (command.type==="undo" && (!draw.picks.length || !draw.history.at(-1)?.roster?.length))
    throw new DrawError("No hay una jugada que deshacer.");
  if (["pick","pickBatch","presentation"].includes(command.type)) draw.roster=rosterWithStats(draw);
  const next=applyCommand(draw,command,randomIndex,pair ? s=>pairCandidates(s,pair) : undefined);
  return save({...next,entryRows,pair,photoScope:current.photoScope,directory,confirmed,nameRequests,nameChanges});
}
