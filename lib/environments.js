import { ageField, applyCommand, emptyDraw, makeDraw, DrawError, POSITIONS, TEAM_IDS, TOTAL } from "./tournament.js";
import { DEMO_ROSTER } from "./demo-roster.js";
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

export function environment(state,practice) {
  const {rehearsal,demoPair,catalog,...official}=state;
  if (!practice) return {...official,confirmed:official.confirmed ?? Boolean(official.roster.length)};
  if (!rehearsal) return emptyDraw();
  if (rehearsal.independent) return rehearsal;
  // Older rehearsals shared the official identity namespace. Keep their draw, isolate future accounts.
  return {...rehearsal,roster:rehearsal.roster ?? official.roster,photoScope:"practice-"+(official.photoScope || "legacy"),independent:true};
}

export function saveEnvironment(state,practice,draw) {
  if (practice) return {...state,rehearsal:{...draw,independent:true}};
  return {...draw,...(state.catalog && {catalog:state.catalog}),...(state.demoPair && {demoPair:state.demoPair}),rehearsal:{...environment(state,true),independent:true}};
}

export function selectDraw(state,practice) {
  const {directory,pair,...draw}=environment(state,practice);
  return draw;
}

export function validName(name) {
  const value=typeof name==="string" ? name.trim().replace(/\s+/g," ") : "";
  if (!value || value.length>80) throw new DrawError("El nombre debe tener entre 1 y 80 caracteres.");
  return value;
}

export class AdministratorRequired extends DrawError {}

export function executeDraw(state,practice,command,randomIndex,scope,actor={}) {
  if (["newEvent","editEvent","deleteArchive"].includes(command.type)) {
    if (practice || (command.type==="deleteArchive" && !actor.admin)) throw new AdministratorRequired("Acceso restringido.");
    return eventCommand(state,command,scope,actor.admin);
  }
  if (!practice && state.done && !["undo","delete","reset","configureDemoPair"].includes(command.type))
    throw new DrawError("El torneo está cerrado. Solo el administrador puede reabrirlo.");
  if (command.type==="configureDemoPair") {
    if (!actor.admin || practice) throw new AdministratorRequired("Acceso restringido.");
    if (command.players!==null && (command.players?.length!==4 || !canPair(makeDraw(DEMO_ROSTER),command.players))) throw new DrawError("Selecciona cuatro jugadores distintos de la demo. Los tres compañeros deben ocupar bombos distintos y el tercero debe ser arquero.");
    return {...state,demoPair:command.players};
  }
  if (!practice && !actor.admin && ["undo","reset","delete","reschedule"].includes(command.type)) {
    throw new AdministratorRequired("Solo el administrador puede realizar esta acción en el sorteo oficial.");
  }
  const current=environment(state,practice);
  const {directory,pair,entryRows,confirmed,nameRequests={},nameChanges=[],...draw}=current;
  const save=next=>saveEnvironment(state,practice,next);
  const locked=!practice && confirmed;
  if (command.type==="saveRosterDraft") {
    if (locked) throw new DrawError("La nómina oficial está confirmada.");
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
  if (command.type==="copyOfficial") {
    if (!practice || !state.roster.length) throw new DrawError("Primero carga una nómina en el oficial.");
    const originals=[...state.roster].sort((a,b)=>a.pot-b.pot);
    const rows=originals.map(({name,position,level,age})=>({name,position,level,age}));
    const next=applyCommand(emptyDraw(),{type:"import",rows},randomIndex);
    for (const player of next.roster) {
      const original=originals[player.id-1];
      if (original.cardName) player.cardName=original.cardName;
    }
    return save({...next,history:[],photoScope:scope,directory:directoryFor(next,scope)});
  }
  if (command.type==="import") {
    if (locked) throw new DrawError("La nómina oficial está confirmada.");
    const next=applyCommand(emptyDraw(),command,randomIndex);
    const plan=matchRoster(directoryFor(current,scope),command.rows,command.choices,command.reviewAll);
    if(plan.pending.length) throw new DrawError("Confirma las fichas de los jugadores.");
    next.roster=next.roster.map(p=>({...p,id:plan.ids[p.id-1]}));
    return save({...next,history:[],photoScope:plan.directory.scope,directory:plan.directory,confirmed:false});
  }
  if (!draw.roster.length) throw new DrawError("Carga primero una nómina.");
  if (command.type==="confirm") {
    if (practice || locked) throw new DrawError("La nómina ya está lista.");
    return save({...current,entryRows:undefined,confirmed:true,history:[]});
  }
  if (command.type==="reset" || command.type==="delete") {
    if (command.type==="delete") {
      const next=save({...emptyDraw(),directory:directoryFor(current,scope),confirmed:false});
      if (!practice) next.catalog={event:{...currentEvent(state),id:scope},archives:archives(state)};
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
  if (!practice && !confirmed) throw new DrawError("Confirma la nómina oficial antes de sortear.");
  if (command.type==="undo" && (!draw.picks.length || !draw.history.at(-1)?.roster?.length))
    throw new DrawError("No hay una jugada que deshacer.");
  if (["pick","pickBatch","presentation"].includes(command.type)) draw.roster=rosterWithStats(draw);
  const next=applyCommand(draw,command,randomIndex,pair ? s=>pairCandidates(s,pair) : undefined);
  return save({...next,entryRows,pair,photoScope:current.photoScope,directory,confirmed,nameRequests,nameChanges});
}
