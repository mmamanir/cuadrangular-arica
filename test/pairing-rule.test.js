import test from "node:test";
import assert from "node:assert/strict";
import { emptyDraw,makeDraw,SLOTS } from "../lib/tournament.js";
import { demoDrawIds } from "../lib/demo-draw.js";
import { DEMO_ROSTER } from "../lib/demo-roster.js";
import { executeDraw,selectDraw } from "../lib/environments.js";
import { pairSettings } from "../lib/pairing-rule.js";

test("turbo de demo aislado, con tómbola, sobres y tandas",()=>{
  const ids=pairSettings(makeDraw(DEMO_ROSTER)).suggested;
  assert.ok(ids.every(Number.isInteger));
  const config={type:"configureDemoPair",players:ids};
  const run=(state,command,admin=false)=>executeDraw(state,false,command,()=>0,"official",{admin});
  assert.throws(()=>run(emptyDraw(),config),/restringido/);
  const state=run(emptyDraw(),config,true);
  const official=run(state,{type:"import",rows:DEMO_ROSTER});
  assert.deepEqual(official.demoPair,ids);
  assert.equal(official.pair,undefined);
  assert.equal(selectDraw(official,false).demoPair,undefined);
  for(const index of [n=>n-1,()=>0]) {
    const picked=[];
    for(const [presentation,command] of [["drum",{type:"pick"}],["packs",{type:"pickBatch",count:10}],["packs",{type:"pickBatch",count:"all"}]]) {
      picked.push(...demoDrawIds({picked,presentation,command},state.demoPair,index));
    }
    assert.equal(new Set(picked).size,44);
    assert.equal(SLOTS[picked.indexOf(ids[0])].team,SLOTS[picked.indexOf(ids[1])].team);
  }
  assert.equal(run(official,{...config,players:null},true).demoPair,null);
});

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
