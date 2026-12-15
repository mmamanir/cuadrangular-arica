import { DrawError } from "./tournament.js";

// The directory lives beside the draws in the versioned database row.
// Existing installations already key credentials and photos by (scope, id).
export function directoryFor(state, fallbackScope) {
  return state.directory ?? {
    scope: state.photoScope ?? fallbackScope,
    people: state.roster.map(({id,name}) => ({id,name})),
  };
}

function key(name) {
  return name.trim().replace(/\s+/g," ").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u0302\u0308]/g,"").normalize("NFC");
}

export function matchRoster(directory, rows, choices = {}, reviewAll = false) {
  const names = rows.map(row=>key(row.name));
  const used = new Set();
  const pending = [];
  const people = [...directory.people];
  let last = people.reduce((max,p)=>Math.max(max,p.id),0);
  let recovered = 0;
  const ids = rows.map(({name,position},index)=>{
    const matches = directory.people.filter(person=>key(person.name)===names[index]);
    const repeated = names.indexOf(names[index]) !== names.lastIndexOf(names[index]);
    let id;
    if (matches.length && (reviewAll || repeated || matches.length>1)) {
      const choice = choices?.[index];
      if (choice === undefined || choice === "") {
        pending.push({index,name,position,matches});
        return null;
      }
      if (choice !== "new") {
        if (!matches.some(person=>person.id===Number(choice))) throw new DrawError("La ficha elegida no corresponde al nombre.");
        id=Number(choice);
      }
    } else id=matches[0]?.id;
    if (id == null) {
      id=++last;
      people.push({id,name:name.trim().replace(/\s+/g," ")});
    } else recovered++;
    if (used.has(id)) throw new DrawError("Una ficha no puede asignarse a dos jugadores. Revisa los nombres repetidos.");
    used.add(id);
    return id;
  });
  return {ids,pending,recovered,directory:{scope:directory.scope,people}};
}

export function activeRows(state,rows) {
  const ids = new Set(state.roster.map(p=>p.id));
  return rows.filter(row=>ids.has(row.player));
}
