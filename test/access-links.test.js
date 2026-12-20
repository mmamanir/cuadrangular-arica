import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getDatabase,query } from "../lib/database.js";
import {
  authenticate,authenticateLink,closeSessions,createAccessLink,currentPlayer,
  generateAccounts,listAccounts,logout,revealCode
} from "../lib/accounts.js";

test("los enlaces dan acceso solo al jugador inscrito y se pueden revocar",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"player-links-"));
  delete process.env.DATABASE_URL;
  delete process.env.VERCEL;
  process.env.LOCAL_DATABASE_PATH=join(dir,"links.sqlite");
  process.env.PLAYER_CODE_SECRET="test-only-1234567890123456789012345678";
  t.after(()=>{getDatabase().local.close();rmSync(dir,{recursive:true});});
  const scope="torneo";
  const roster=[{id:1,name:"José Díaz"},{id:2,name:"Jose Diaz"}];
  const state={roster,photoScope:scope};
  const [first,second]=await generateAccounts(state);
  const request=token=>({cookies:{get:()=>({value:token})}});
  const enter=link=>authenticateLink(scope,link,roster);

  assert.equal(await createAccessLink(scope,3),null);
  const link=await createAccessLink(scope,1);
  const another=await createAccessLink(scope,1);
  const otherPlayer=await createAccessLink(scope,2);
  assert.notEqual(link,another);
  assert.equal((await query("SELECT token_hash FROM player_access_links")).some(r=>r.token_hash===link),false);
  assert.ok((await listAccounts(scope)).every(a=>!a.accessed));
  assert.equal(await authenticateLink("otro",link,roster),null);
  assert.equal(await authenticateLink(scope,link,[roster[1]]),null);
  for(const invalid of [null,"",{},first.password,link.slice(1),link.replace(/^./,c=>c==="a"?"b":"a")])
    assert.equal(await enter(invalid),null);

  const session=request(await enter(link));
  assert.equal((await currentPlayer(session,scope)).username,first.username);
  await logout(session,scope);
  assert.ok(!await currentPlayer(session,scope));
  const reused=request(await enter(link));
  assert.equal((await currentPlayer(reused,scope)).player,1);
  const resent=request(await enter(another));
  assert.ok(!await currentPlayer(reused,scope));
  assert.equal((await currentPlayer(resent,scope)).player,1);
  const other=request(await enter(otherPlayer));
  assert.equal((await currentPlayer(other,scope)).username,second.username);
  assert.equal(await revealCode(scope,1),first.password);

  const [reset]=await generateAccounts(state,1);
  assert.ok(!await currentPlayer(resent,scope));
  assert.equal(await enter(link),null);
  assert.equal(await enter(another),null);
  assert.ok(await enter(otherPlayer));
  assert.ok(await authenticate(scope,reset.username,reset.password,roster));
  const expired=await createAccessLink(scope,1);
  await query("UPDATE player_access_links SET expires=0 WHERE player=1");
  assert.equal(await enter(expired),null);
  const renewed=await createAccessLink(scope,1);
  assert.ok(await enter(renewed));
  await closeSessions(scope);
  assert.equal(await enter(renewed),null);
  assert.equal(await enter(otherPlayer),null);
});
