import { eventTitle } from "./event.js";
import { DrawError, emptyDraw, fixtureTeams, publicDraw, TEAM_IDS } from "./tournament.js";

export const initialEvent={id:"ultimo-partido-2026",title:eventTitle};
export const currentEvent=state=>state.catalog?.event ?? initialEvent;
export const archives=state=>state.catalog?.archives ?? [];
export const eventPath=event=>event ? "/evento/"+event.id : "/en-vivo";

export function standings(draw) {
  if (!draw.done || !draw.matches[3]) return [];
  const rows=TEAM_IDS.map(team=>({team,goals:0,against:0,won:0,played:0}));
  draw.matches.forEach(({home,away,winner},i)=>{
    fixtureTeams(draw,i).forEach((id,side)=>{
      const row=rows[id-1];
      row.goals+=side?away:home;
      row.against+=side?home:away;
      row.played++;
      if (winner===id) row.won++;
    });
  });
  return [3,2].flatMap(i=>{
    const winner=draw.matches[i].winner;
    return [winner,fixtureTeams(draw,i).find(id=>id!==winner)].map(id=>rows[id-1]);
  });
}

function details(input,id) {
  const read=(key,max)=>{
    const value=input[key]??"";
    if(typeof value!=="string" || value.length>max) throw new DrawError("Revisa los datos del torneo.");
    return value.trim();
  };
  const title=read("title",72), date=read("date",10), cover=read("cover",95000);
  if (!title) throw new DrawError("Escribe el nombre del torneo.");
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date)) throw new DrawError("Revisa la fecha.");
  if (cover && !/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(cover)) throw new DrawError("Revisa la imagen de portada.");
  return {id,title,date,cover,place:read("place",95),description:read("description",240)};
}

// Store the immutable public result and its isolated portrait scope in the
// same revision as the next tournament. Never nest old rosters in undo history.
export function eventCommand(state,command,id,admin) {
  const event=currentEvent(state), previous=archives(state);
  if (command.type==="deleteArchive") {
    const target=previous.find(a=>a.event.id===command.id);
    if (!admin || !target || command.title!==target.event.title) throw new DrawError("Confirma el nombre exacto del torneo.");
    return {...state,catalog:{event,archives:previous.filter(a=>a!==target)}};
  }
  if (command.type==="editEvent") {
    if(state.done) throw new DrawError("El torneo ya está cerrado.");
    return {...state,catalog:{event:details(command,event.id),archives:previous}};
  }
  if (!state.done || !state.matches[3]) throw new DrawError("Cierra el torneo antes de crear otro.");
  const draw=publicDraw(state);
  const snapshot={event,draw,scope:state.photoScope};
  return {...emptyDraw(),confirmed:false,rehearsal:state.rehearsal,demoPair:state.demoPair,
    catalog:{event:details(command,id),archives:[snapshot,...previous]}};
}
