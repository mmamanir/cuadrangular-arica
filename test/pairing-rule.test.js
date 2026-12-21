import test from "node:test";
import assert from "node:assert/strict";
import { emptyDraw,makeDraw,SLOTS } from "../lib/tournament.js";
import { demoDrawIds } from "../lib/demo-draw.js";
import { DEMO_ROSTER } from "../lib/demo-roster.js";
import { executeDraw,selectDraw } from "../lib/environments.js";
import { pairSettings } from "../lib/pairing-rule.js";

test("turbo de demo aislado, con ruleta, sobres y tandas",()=>{
  const ids=[...pairSettings(makeDraw(DEMO_ROSTER)).suggested.slice(0,2),1,5];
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
    checkTeams(ids,id=>SLOTS[picked.indexOf(id)].team);
  }
  assert.equal(run(official,{...config,players:null},true).demoPair,null);
});

function checkTeams(ids,team) {
  const [a,b,keeper,other]=ids.map(team);
  assert.equal(a,b);
  assert.equal(a,keeper);
  assert.notEqual(a,other);
}

test("el trío privado comparte equipo en sorteos individuales y por tandas",()=>{
  const run=(state,command,admin=false)=>executeDraw(state,false,command,n=>n-1,"official",{admin});
  let state=run(emptyDraw(),{type:"import",rows:DEMO_ROSTER});
  const [first,other]=state.roster;
  const second=state.roster.find(p=>p.position!==first.position);
  const configure=players=>({type:"configurePair",players});
  const ids=[second.id,state.roster.find(p=>p.position==="medio").id,first.id,other.id];
  assert.throws(()=>run(state,configure(ids)),/restringido/);
  assert.throws(()=>run(state,configure([first.id,other.id]),true),/cupos/);
  state=run(state,configure(ids),true);
  assert.equal(selectDraw(state,false).pair,undefined);
  state=run(state,{type:"confirm"});
  state=run(state,{type:"pick"});
  state=run(state,{type:"pickBatch",count:10});
  state=run(state,{type:"pickBatch",count:"all"});
  checkTeams(ids,id=>state.picks.find(p=>p.id===id).team);
  assert.ok(state.history.every(snapshot=>!snapshot.pair));
  assert.deepEqual(run(state,configure(null),true).pair,null);
});

test("solo sugiere nombres completos únicos, ignorando tildes, espacios y mayúsculas",()=>{
  const roster=[" ANDRES  MAMANI ","Miguel","Miguel Mamani Pérez"].map((name,id)=>({name,id:id+1}));
  assert.deepEqual(pairSettings({roster}).suggested,[1,null,null,null]);
  roster.push({name:"Andrés Mamani",id:4});
  assert.deepEqual(pairSettings({roster}).suggested,[null,null,null,null]);
});

test("turbo prioriza los nombres actuales y separa los bombos antes de empezar",()=>{
  const rows=DEMO_ROSTER.map(p=>({...p,level:5}));
  const mids=rows.filter(p=>p.position==="medio");
  mids[0].name="ANDRES Ignacio Mamani Rivas";
  mids[1].name="Miguel Mamani Rivas";
  mids[2].name="Miguel Mamani";
  rows[0].name="Hector Saavedra Jofre";
  mids[4].name="Moisés Octavio Romero Huancas";
  const state=makeDraw(rows);
  const ids=pairSettings(state).suggested;
  assert.deepEqual(ids,[21,22,1,25]);
  const configure=(s,players)=>executeDraw(s,false,{type:"configurePair",players},()=>0,"official",{admin:true});
  const active=configure(state,ids);
  assert.deepEqual(configure(active,null).roster,state.roster);
  assert.equal(active.roster.filter((p,i)=>p.pot!==state.roster[i].pot).length,2);
  const result=executeDraw(active,false,{type:"pickBatch",count:"all"},()=>0,"official");
  checkTeams(ids,id=>result.picks.find(p=>p.id===id).team);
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
test("el ensayo aísla Turbo, valida al arquero y mantiene las restricciones en la ruleta",()=>{
  const run=(state,command,admin=false)=>executeDraw(state,true,command,n=>n-1,"test",{admin});
  const initial={...makeDraw(DEMO_ROSTER),rehearsal:{...makeDraw(DEMO_ROSTER),independent:true}};
  const ids=[21,26,2,23];
  const configure=players=>({type:"configurePair",players});
  assert.throws(()=>run(initial,configure(ids)),/restringido/);
  assert.throws(()=>run(initial,configure([21,26,5,23]),true),/arquero/);
  assert.throws(()=>run(initial,configure([21,26,2,21]),true),/distintos/);
  let state=run(initial,configure(ids),true);
  assert.equal(state.pair,undefined);
  assert.equal(selectDraw(state,true).pair,undefined);
  state=run(state,{type:"presentation",mode:"wheel"});
  while(state.rehearsal.picks.length<44) state=run(state,{type:"pick"});
  checkTeams(ids,id=>state.rehearsal.picks.find(p=>p.id===id).team);
  assert.equal(state.picks.length,0);
  assert.throws(()=>run(state,configure([21,23,2,26]),true),/cupos/);
});

test("las parejas guardadas anteriormente siguen siendo compatibles",()=>{
  const state={...makeDraw(DEMO_ROSTER),pair:[1,21]};
  const result=executeDraw(state,false,{type:"pickBatch",count:"all"},n=>n-1,"test");
  const [a,b]=state.pair.map(id=>result.picks.find(p=>p.id===id));
  assert.equal(a.team,b.team);
});
