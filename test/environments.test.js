import { randomBytes,scryptSync } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { emptyDraw, publicDraw } from "../lib/tournament.js";
import { DEMO_ROSTER } from "../lib/demo-roster.js";
import { executeDraw,selectDraw } from "../lib/environments.js";
import { revealCode,usernames,generateAccounts,authenticate,currentPlayer,listAccounts,clearAccounts } from "../lib/accounts.js";
import {getDatabase} from "../lib/database.js";
import {retiredMode} from "../lib/player-mode.js";

test("las solicitudes de ensayo no pueden convertirse en operaciones oficiales",()=>{
  const blocked=query=>retiredMode({url:"https://example.test/api/tournament?"+query});
  for (const query of ["mode=practice","mode=demo","practice=1","mode=official&mode=practice","practice=0&practice=1"])
    assert.equal(blocked(query),true);
  for (const query of ["","mode=official&admin=1","organizer=1","event=copa"])
    assert.equal(blocked(query),false);
});

test("solo el oficial está disponible y los datos antiguos permanecen aislados",()=>{
  const load=s=>executeDraw(s,{type:"import",rows:DEMO_ROSTER},()=>0,"official");
  const run=(s,type,actor={},extra={})=>executeDraw(s,{type,...extra},()=>0,"unused",actor);
  const draft=load(emptyDraw());
  assert.throws(()=>run(draft,"pick"));
  const confirmed=run(load(draft),"confirm");
  const official=run(confirmed,"pick");
  assert.equal(official.rehearsal,undefined);
  const legacy={...official,rehearsal:{...emptyDraw(),photoScope:"old"},demoPair:[1,2]};
  assert.deepEqual(selectDraw(legacy),selectDraw(official));
  for (const type of ["copyOfficial","configureDemoPair","configurePracticePair"]) {
    assert.throws(()=>run(legacy,type,{admin:true}));
  }
  assert.throws(()=>load(legacy));
  for(const type of ["reset","delete","undo"]) {
    assert.throws(()=>run(legacy,type));
    assert.deepEqual(run(legacy,type,{admin:true}).rehearsal,legacy.rehearsal);
  }
  const reset=run(legacy,"reset",{admin:true});
  assert.deepEqual(reset.roster,official.roster);
  assert.equal(reset.picks.length,0);
  assert.throws(()=>run(reset,"undo"));
  assert.throws(()=>load(reset));
  const player=official.picks[0].id;
  const renamed=run(legacy,"rename",{email:"test@example.com"},{player,name:"Nombre corregido"});
  assert.deepEqual(renamed.picks[0],{...official.picks[0],name:"Nombre corregido"});
  assert.equal(renamed.nameChanges[0].from,official.picks[0].name);
  assert.throws(()=>run(renamed,"undo"),/administrador/);
  const undone=run(renamed,"undo",{admin:true});
  assert.equal(undone.roster.find(p=>p.id===player).name,"Nombre corregido");
  assert.throws(()=>run(undone,"undo"));
  assert.equal(undone.confirmed,true);
});

test("solo el administrador puede reabrir, reprogramar o repetir un oficial terminado",()=>{
  const run=(s,type,extra={},admin=false)=>executeDraw(s,{type,...extra},()=>0,"official",{admin});
  let state=run(emptyDraw(),"import",{rows:DEMO_ROSTER});
  state=run(run(state,"confirm"),"pickBatch",{count:"all"});
  for(let i=0;i<4;i++) state=run(state,"color");
  state=run(run(state,"pairings"),"schedule",{times:["10:00","11:00","12:00","13:00"]});
  for(let index=0;index<4;index++) state=run(state,"score",{index,home:1,away:0});
  const closed=run(state,"finish");
  for(const type of ["undo","reset","delete"]) {
    assert.throws(()=>run(closed,type,{admin:true}),/administrador/);
  }
  const reopened=run(closed,"undo",{},true);
  assert.equal(reopened.done,false);
  const times=["10:30","11:30","12:30","13:30"];
  assert.throws(()=>run(reopened,"reschedule",{times}),/administrador/);
  const edited=run(reopened,"reschedule",{times,swap:true},true);
  assert.deepEqual(edited.times,times);
  assert.deepEqual(edited.pairings,closed.pairings);
  assert.deepEqual(edited.matches,closed.matches);
  const reset=run(closed,"reset",{},true);
  assert.deepEqual(reset.roster,closed.roster);
  assert.equal(run(reset,"pick").picks.length,1);
  const deleted=run(closed,"delete",{},true);
  assert.equal(deleted.roster.length,0);
  assert.equal(run(deleted,"import",{rows:DEMO_ROSTER}).confirmed,false);
});

test("nombres repetidos, generación incremental y renovación de clave",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"arica-accounts-"));
  process.env.PLAYER_CODE_SECRET="test-only-1234567890123456789012345678";
  delete process.env.DATABASE_URL;
  delete process.env.VERCEL;
  process.env.LOCAL_DATABASE_PATH=join(dir,"accounts.sqlite");
  t.after(()=>{getDatabase().local.close();rmSync(dir,{recursive:true});});
  const roster=[{id:2,name:"José Díaz"},{id:1,name:"Jose Diaz"}];
  assert.deepEqual(usernames(roster).map(p=>p.username),["jose.diaz","jose.diaz.2"]);
  const state={roster,photoScope:"group"};
  const [first]=await generateAccounts(state);
  assert.deepEqual(await generateAccounts(state),[]);
  assert.equal(JSON.stringify(await listAccounts("group")).includes(first.password),false);
  assert.equal(await authenticate("group",first.username,"wrong"),null);
  assert.equal(await revealCode("group",1),first.password);
  assert.equal(await revealCode("other",1),null);
  process.env.PLAYER_CODE_SECRET+="changed";
  assert.equal(await revealCode("group",1),null);
  process.env.PLAYER_CODE_SECRET=process.env.PLAYER_CODE_SECRET.slice(0,-7);
  const token=await authenticate("group",first.username,first.password);
  const request={cookies:{get:()=>({value:token})}};
  assert.equal((await currentPlayer(request,"group")).player,1);
  assert.ok(!await currentPlayer(request,"different"));
  const [next]=await generateAccounts(state,1);
  assert.ok(!await currentPlayer(request,"group"));
  assert.equal(await authenticate("group",first.username,first.password),null);
  assert.ok(await authenticate("group",first.username,next.password));
  assert.equal(await revealCode("group",1),next.password);
  getDatabase().local.exec("UPDATE player_logins SET salt='old-format' WHERE player=1");
  assert.equal(await revealCode("group",1),null);
  const legacySalt=randomBytes(16).toString("hex");
  const original=randomBytes(12).toString("hex");
  const digest=scryptSync(original,legacySalt,32).toString("hex");
  getDatabase().local.prepare("UPDATE player_logins SET salt=?,digest=? WHERE player=1").run(legacySalt,digest);
  const [code,concurrent]=await Promise.all([revealCode("group",1),revealCode("group",1)]);
  assert.equal(code.length,12);
  assert.equal(code,concurrent);
  assert.equal(code,await revealCode("group",1));
  assert.ok(await authenticate("group",first.username,original));
  assert.ok(await authenticate("group",first.username,code));
  assert.equal(await authenticate("group","jose.diaz.2",code),null);
  const [reset]=await generateAccounts(state,1);
  assert.equal(await authenticate("group",first.username,original),null);
  assert.equal(await authenticate("group",first.username,code),null);
  assert.ok(await authenticate("group",first.username,reset.password));
  await clearAccounts("group");
  assert.deepEqual(await listAccounts("group"),[]);
});
