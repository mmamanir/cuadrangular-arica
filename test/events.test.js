import test from "node:test";
import assert from "node:assert/strict";
import { makeDraw } from "../lib/tournament.js";
import { DEMO_ROSTER } from "../lib/demo-roster.js";
import { executeDraw,selectDraw } from "../lib/environments.js";
import { currentEvent, archives, standings } from "../lib/events.js";

const run=(s,command,admin=false)=>executeDraw(s,false,command,()=>0,"next-cup",{admin});
let s={...makeDraw(DEMO_ROSTER),photoScope:"original",confirmed:true};
s=run(s,{type:"pickBatch",count:"all"});
for(const color of ["rojo","verde","azul","negro"]) s=run(s,{type:"color",color});
s=run(s,{type:"pairings",teams:[1,2,3,4]});
s=run(s,{type:"schedule",times:["09:00","10:00","11:00","12:00"]});
for(const [index,home,away,winner] of [[0,3,1],[1,1,2],[2,2,1],[3,1,1,4]]) s=run(s,{type:"score",index,home,away,winner});
const done=run(s,{type:"finish"});
const next=run(done,{type:"newEvent",title:"Copa 2027",date:"2027-01-25"});

test("el desempate decide el podio sin sumar goles inexistentes",()=>{
  const table=standings(done);
  assert.deepEqual(table.map(r=>r.team),[4,1,2,3]);
  assert.equal(table.reduce((n,r)=>n+r.goals,0),12);
  assert.ok(table.every(r=>r.played===2));
  assert.equal(run(done,{type:"undo"},true).done,false);
  assert.throws(()=>run(done,{type:"undo"}));
  assert.throws(()=>run(done,{type:"rename",player:1,name:"otro"}));
});

test("crear un torneo preserva el anterior y mantiene privado su registro",()=>{
  assert.throws(()=>run(s,{type:"newEvent",title:"No"}));
  assert.throws(()=>executeDraw(done,true,{type:"newEvent",title:"No"},()=>0,"bad"));
  assert.equal(next.roster.length,0);
  assert.equal(next.photoScope,undefined);
  assert.equal(currentEvent(next).title,"Copa 2027");
  const [old]=archives(next);
  assert.equal(old.event.id,currentEvent(done).id);
  assert.equal(old.scope,"original");
  assert.deepEqual(standings(old.draw),standings(done));
  assert.equal(old.draw.picks.length,44);
  assert.doesNotMatch(JSON.stringify(old.draw),/"(level|age|roster|history|pair|directory|photoScope)":/);
  const loaded=run(next,{type:"import",rows:DEMO_ROSTER});
  assert.equal(archives(loaded).length,1);
  assert.equal(selectDraw(loaded,false).catalog,undefined);
  const cmd={type:"deleteArchive",id:old.event.id,title:old.event.title};
  assert.throws(()=>run(loaded,cmd));
  assert.throws(()=>run(loaded,{...cmd,title:"otro"},true));
  assert.equal(archives(run(loaded,cmd,true)).length,0);
});
