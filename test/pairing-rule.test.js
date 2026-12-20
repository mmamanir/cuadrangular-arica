import test from "node:test";
import assert from "node:assert/strict";
import { emptyDraw } from "../lib/tournament.js";
import { DEMO_ROSTER } from "../lib/demo-roster.js";
import { executeDraw,selectDraw } from "../lib/environments.js";
import { pairSettings } from "../lib/pairing-rule.js";

test("la pareja privada comparte equipo en sorteos individuales y por tandas",()=>{
  const run=(state,command,admin=false)=>executeDraw(state,false,command,n=>n-1,"official",{admin});
  let state=run(emptyDraw(),{type:"import",rows:DEMO_ROSTER});
  const [first,other]=state.roster;
  const second=state.roster.find(p=>p.position!==first.position);
  const configure=players=>({type:"configurePair",players});
  const ids=[first.id,second.id];
  assert.throws(()=>run(state,configure(ids)),/restringido/);
  assert.throws(()=>run(state,configure([first.id,other.id]),true),/cupos/);
  state=run(state,configure(ids),true);
  assert.equal(selectDraw(state,false).pair,undefined);
  state=run(state,{type:"confirm"});
  state=run(state,{type:"pick"});
  state=run(state,{type:"pickBatch",count:10});
  state=run(state,{type:"pickBatch",count:"all"});
  const teams=ids.map(id=>state.picks.find(p=>p.id===id).team);
  assert.equal(teams[0],teams[1]);
  assert.ok(state.history.every(snapshot=>!snapshot.pair));
  assert.deepEqual(run(state,configure(null),true).pair,null);
});

test("solo sugiere nombres completos únicos, ignorando tildes, espacios y mayúsculas",()=>{
  const roster=[" ANDRES  MAMANI ","Miguel","Miguel Mamani Pérez"].map((name,id)=>({name,id:id+1}));
  assert.deepEqual(pairSettings({roster}).suggested,[1,null]);
  roster.push({name:"Andrés Mamani",id:4});
  assert.deepEqual(pairSettings({roster}).suggested,[null,null]);
});
