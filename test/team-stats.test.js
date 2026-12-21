import test from "node:test";
import assert from "node:assert/strict";
import { cardLines, cardFor } from "../lib/player-card.js";
import { DEMO_ROSTER } from "../lib/demo-roster.js";
import { applyCommand, makeDraw, publicDraw, TEAM_IDS, POSITIONS, TOTAL } from "../lib/tournament.js";
import { executeDraw, selectDraw } from "../lib/environments.js";
import { cardSummary, balanceLabel, finalSummary } from "../lib/team-stats.js";

const roster=DEMO_ROSTER.map((p,i)=>({...p,age:20+i}));
const complete=applyCommand(makeDraw(roster),{type:"pickBatch",count:"all"},()=>0);
const run=(state,command,practice=false)=>executeDraw(state,practice,command,()=>0,"test",{admin:true});

test("nombre de carta conserva los apellidos y admite una variante manual",()=>{
  for (const [name,expected] of [
    ["Andrés Ignacio Mamani Rivas",["Andrés","Mamani Rivas"]],
    ["Kristopher Marcelo Ignacio Soto Palma",["Kristopher","Soto Palma"]],
    ["Marcos Manuel Duarte Del Canto",["Marcos","Duarte Del Canto"]],
    ["José De la Cruz Del Río",["José","De la Cruz Del Río"]],
    ["Miguel Mamani Rivas",["Miguel","Mamani Rivas"]],
    ["José Duarte",["José","Duarte"]],
    ["Pepe",["Pepe",""]],
  ]) assert.deepEqual(cardLines({name}),expected);
  assert.deepEqual(cardLines({name:"Pepe",cardName:"José Pedro López Vera"}),["José","Pedro López Vera"]);
});

test("las cartas se corrigen sin cambiar la identidad, incluso al deshacer o copiar a ensayo",()=>{
  const person=complete.picks[0];
  const change={type:"cardName",player:person.id,name:"  Pepe   Díaz "};
  const state=run(complete,change);
  assert.equal(state.picks[0].name,person.name);
  assert.equal(publicDraw(state).picks[0].cardName,"Pepe Díaz");
  assert.equal(run(state,{type:"undo"}).picks[0].cardName,"Pepe Díaz");
  const copy=run(state,{type:"copyOfficial"},true);
  const p=selectDraw(copy,true).roster.find(p=>p.name===person.name);
  assert.equal(p.cardName,"Pepe Díaz");
  const reset=run(copy,{...change,player:p.id,name:""},true);
  assert.equal(selectDraw(reset,true).roster.find(x=>x.id===p.id).cardName,undefined);
  assert.equal(selectDraw(reset,false).picks[0].cardName,"Pepe Díaz");
  assert.throws(()=>run(state,{...change,name:"x".repeat(43)}),/42/);
});

test("sin niveles ni edades individuales en vivo, tampoco al revelar el último jugador",()=>{
  for(const practice of [false,true]) {
    const state=selectDraw(practice?{...complete,rehearsal:{...complete,independent:true}}:complete,practice);
    for (let n=0;n<=TOTAL;n++) {
      const visible=publicDraw({...state,picks:state.picks.slice(0,n),presentation:"wheel"});
      assert.doesNotMatch(JSON.stringify(visible),/"(age|level|roster|history)":/);
      if(n<TOTAL) assert.equal(visible.summary,null);
      else assert.deepEqual(visible.summary,finalSummary(complete.picks,TEAM_IDS,TOTAL));
    }
  }
});

test("brecha en puntos, dispersión, edades incompletas y jugadores intercambiados",()=>{
  const picks=complete.picks.map(p=>({...p,level:p.team===1?9:7,age:p.team===1?undefined:28}));
  const result=finalSummary(picks,TEAM_IDS,TOTAL);
  assert.equal(result.difference,20);
  assert.equal(result.ages[0],null);
  assert.deepEqual(result.ages[1],{min:28,max:28,count:11,average:28});
  assert.deepEqual(result.balanced,TEAM_IDS);
  const swapped=applyCommand({...complete,picks},{type:"swapPlayers",first:picks[0].id,second:picks[1].id},()=>0);
  const after=publicDraw(swapped).summary;
  assert.equal(after.difference,18.2);
  assert.deepEqual(after.balanced,[3,4]);
  assert.deepEqual([3,6,10,11].map(balanceLabel),["Muy equilibrado","Equilibrado","Diferencia moderada","Diferencia considerable"]);
});

test("el radar usa sólo jugadores de campo y los promedios públicos coinciden con los privados",()=>{
  const keep=complete.picks[0], field=complete.picks[4];
  assert.equal(cardSummary([keep],POSITIONS).skills,undefined);
  assert.deepEqual(cardSummary([keep,field],POSITIONS).skills,cardFor(field).stats);
  assert.deepEqual(cardSummary([],POSITIONS).lines,[null,null,null,null]);
  assert.deepEqual(cardSummary(complete.picks,POSITIONS),cardSummary(publicDraw(complete).picks,POSITIONS));
});
