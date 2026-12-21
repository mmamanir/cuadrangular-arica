import test from "node:test";
import assert from "node:assert/strict";
import { emptyDraw,makeDraw,SLOTS } from "../lib/tournament.js";
import { demoDrawIds } from "../lib/demo-draw.js";
import { DEMO_ROSTER } from "../lib/demo-roster.js";
import { executeDraw,selectDraw } from "../lib/environments.js";
import { pairSettings } from "../lib/pairing-rule.js";

test("turbo de demo aislado, con ruleta, sobres y tandas",()=>{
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
    for(const [presentation,command] of [["wheel",{type:"pick"}],["packs",{type:"pickBatch",count:10}],["packs",{type:"pickBatch",count:"all"}]]) {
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

test("turbo prioriza los nombres actuales y separa los bombos antes de empezar",()=>{
  const rows=DEMO_ROSTER.map(p=>({...p,level:5}));
  const mids=rows.filter(p=>p.position==="medio");
  mids[0].name="ANDRES Ignacio Mamani Rivas";
  mids[1].name="Miguel Mamani Rivas";
  mids[2].name="Miguel Mamani";
  const state=makeDraw(rows);
  const ids=pairSettings(state).suggested;
  assert.deepEqual(ids,mids.slice(0,2).map(p=>rows.indexOf(p)+1));
  const configure=(s,players)=>executeDraw(s,false,{type:"configurePair",players},()=>0,"official",{admin:true});
  const active=configure(state,ids);
  assert.deepEqual(configure(active,null).roster,state.roster);
  assert.equal(active.roster.filter((p,i)=>p.pot!==state.roster[i].pot).length,2);
  const result=executeDraw(active,false,{type:"pickBatch",count:"all"},()=>0,"official");
  const pair=result.picks.filter(p=>ids.includes(p.id));
  assert.equal(pair.length,2);
  assert.equal(pair[0].team,pair[1].team);
  mids[3].name="Miguel Mamani Rivas";
  assert.equal(pairSettings(makeDraw(rows)).suggested[1],null);
});

test("la edad opcional desempata niveles dentro de cada posición",()=>{
  const rows=DEMO_ROSTER.map(p=>({...p,level:5}));
  const mids=rows.filter(p=>p.position==="medio");
  Object.assign(mids[0],{level:6,age:60});
  Object.assign(mids[1],{age:35});
  Object.assign(mids[2],{age:20});
  const sorted=makeDraw(rows).roster.filter(p=>p.position==="medio");
  assert.deepEqual(sorted.slice(0,4).map(p=>p.age),[60,20,35,undefined]);
  mids[0].age=-2;
  assert.throws(()=>makeDraw(rows),/edad/);
});
