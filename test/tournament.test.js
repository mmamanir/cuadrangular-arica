import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DEMO_ROSTER } from "../lib/demo-roster.js";
import { readRoster } from "../lib/workbook.js";
import { cardFor, rollCardStats } from "../lib/player-card.js";
import {
  applyCommand, eligibleForSlot, fixtureTeams, makeDraw, publicDraw, SLOTS,
  stageOf, TEAM_IDS, wheelPool,
} from "../lib/tournament.js";

const first = () => 0;
const execute = (state, command) => applyCommand(state, command, first);

test("las tandas respetan los bombos, las asignaciones previas y el último grupo incompleto", () => {
  const start = execute(makeDraw(DEMO_ROSTER), {type:"pick"});
  const ten = {type:"pickBatch", count:10};
  const all = {type:"pickBatch", count:"all"};
  const partial = execute(start, ten);
  assert.equal(partial.picks.length, 11);
  assert.deepEqual(partial.picks[0], start.picks[0]);
  assert.equal(publicDraw(partial).batchStart, 1);
  assert.equal(execute(partial, {type:"undo"}).picks.length, 10);
  let draw = partial;
  for (const size of [21, 31, 41, 44]) {
    draw = execute(draw, ten);
    assert.equal(draw.picks.length, size);
  }
  assert.deepEqual(draw.picks, execute(start, all).picks);
  assert.equal(new Set(draw.picks.map(p=>p.id)).size, 44);
  assert.equal(stageOf(draw), "colors");
  assert.throws(()=>execute(draw, ten));
  assert.throws(()=>execute(start, {type:"pickBatch",count:-1}));
});

test("card attributes reflect the level and position and allow random variation", () => {
  const middle = () => 7;
  const striker = rollCardStats("delantero", 8, middle);
  const defender = rollCardStats("defensa", 8, middle);
  assert.ok(striker[1] > defender[1]);
  assert.ok(defender[4] > striker[4]);
  assert.ok(rollCardStats("delantero", 10, middle)[1] > striker[1]);
  assert.notDeepEqual(rollCardStats("delantero", 8, first), striker);
  assert.throws(() => makeDraw(DEMO_ROSTER.map((player) => ({ ...player, level: 11 }))), /1 al 10/);
});

test("public and private views reconstruct the same cosmetic card, including older draws", () => {
  const draw = execute(makeDraw(DEMO_ROSTER), { type: "pick" });
  const player = draw.picks[0];
  for (const seed of [0, 1024, undefined]) {
    player.cardSeed = seed;
    const card = cardFor(player);
    const publicPlayer = JSON.parse(JSON.stringify(publicDraw(draw))).picks[0];
    assert.deepEqual(cardFor(publicPlayer), card);
    assert.deepEqual(cardFor({ ...player, level: 5 }), card);
    assert.equal(card.stats.length, 6);
    assert.ok(card.stats.every(({ value }) => value >= 1 && value <= 99));
  }
});

test("la ruleta muestra toda la posición y admite solo giros individuales",()=>{
  const initial=makeDraw(DEMO_ROSTER);
  const wheel=execute(initial,{type:"presentation",mode:"wheel"});
  assert.equal(wheel.history.length,initial.history.length);
  for (const count of [10,"all"]) assert.throws(()=>execute(wheel,{type:"pickBatch",count}),/un jugador por giro/);
  assert.equal(publicDraw(wheel).wheelPool.length,4);
  assert.deepEqual(publicDraw(wheel).wheelPool,wheelPool(wheel));
  const one=execute(wheel,{type:"pick"});
  const visible=publicDraw(one);
  assert.equal(visible.picks[0].presentation,"wheel");
  assert.deepEqual(visible.picks[0].wheelPool,wheelPool(wheel));
  assert.equal(visible.wheelPool.length,3);
  assert.ok(!visible.wheelPool.some(player=>player.id===one.picks[0].id));
  assert.equal(one.picks[0].id,execute(initial,{type:"pick"}).picks[0].id);
  const packs=execute(one,{type:"presentation",mode:"packs"});
  const batch=execute(packs,{type:"pickBatch",count:10});
  assert.deepEqual(batch.picks[0],one.picks[0]);
  assert.equal(batch.picks.length,11);
  let complete=one;
  while(complete.picks.length<SLOTS.length) {
    const slot=SLOTS[complete.picks.length];
    const pool=wheelPool(complete);
    assert.equal(pool.length,SLOTS.slice(complete.picks.length).filter(s=>s.position===slot.position).length);
    assert.ok(pool.every(({id})=>complete.roster.some(p=>p.id===id && p.position===slot.position)));
    const previous=complete;
    complete=execute(complete,{type:"pick"});
    assert.equal(complete.picks.length-previous.picks.length,pool.length===2 ? 2 : 1);
    if(pool.length===2) {
      assert.deepEqual(execute(complete,{type:"undo"}).picks,previous.picks);
      assert.equal(publicDraw(complete).picks.at(-1).wheelPool.length,1);
    }
  }
  assert.equal(publicDraw(complete).wheelPool.length,0);
  assert.equal(publicDraw({...initial,presentation:"drum"}).presentation,"wheel");
  assert.throws(()=>execute({...initial,presentation:"drum"},{type:"pickBatch",count:10}),/un jugador por giro/);
});

test("la ruleta puede elegir el último bombo primero y volver a sobres sin repetir cupos",()=>{
  let state=execute(makeDraw(DEMO_ROSTER),{type:"presentation",mode:"wheel"});
  const last=n=>n-1;
  for (const expected of [4,16,16,8]) {
    assert.equal(publicDraw(state).wheelPool.length,expected);
    state=applyCommand(state,{type:"pick"},last);
    assert.equal(state.picks.at(-1).pot,expected/4);
    state=execute(state,{type:"presentation",mode:"packs"});
    for(let i=1;i<expected;i++) state=execute(state,{type:"pick"});
    if(state.picks.length<44) state=execute(state,{type:"presentation",mode:"wheel"});
  }
  assert.equal(new Set(state.picks.map(p=>p.id)).size,44);
  for(const slot of SLOTS) assert.equal(state.picks.filter(p=>p.position===slot.position && p.pot===slot.pot && p.team===slot.team).length,1);
});

test("the downloadable Excel is the same roster as the demo", async () => {
  const bytes = await readFile(new URL("../public/demo-jugadores.xlsx", import.meta.url));
  const file = new File([bytes], "demo-jugadores.xlsx");
  assert.deepEqual(await readRoster(file), DEMO_ROSTER);
});

test("every team receives exactly one player from every position and pot", () => {
  let state = makeDraw(DEMO_ROSTER);
  assert.throws(() => execute(state, { type: "pick", id: eligibleForSlot(state)[0].id }), /aleatoria/);
  assert.throws(() => execute(state, { type: "swapPlayers", first:1, second:2 }), /Completa el reparto/);
  state = execute(state, { type: "pick" });
  assert.equal(execute(state, { type: "undo" }).picks.length, 0);
  for (const slot of SLOTS.slice(1)) {
    state = execute(state, { type: "pick" });
    const { position, pot, team } = state.picks.at(-1);
    assert.deepEqual({ position, pot, team }, slot);
  }
  assert.equal(new Set(state.picks.map(({ id }) => id)).size, 44);
  TEAM_IDS.forEach((team) => assert.equal(state.picks.filter((pick) => pick.team === team).length, 11));
  const [first,second] = state.picks;
  const swapped = execute(state,{type:"swapPlayers",first:first.id,second:second.id});
  assert.equal(swapped.picks[0].team,second.team);
  assert.equal(swapped.picks[1].team,first.team);
  assert.throws(()=>execute(state,{type:"swapPlayers",first:first.id,second:state.picks.at(-1).id}),/posición y bombo/);
  const visible = publicDraw(state);
  assert.equal(visible.picks.length, 44);
  assert.ok(visible.picks.every((pick) => !Object.hasOwn(pick, "level")));
  assert.ok(!Object.hasOwn(visible, "roster"));
  assert.equal(stageOf(visible), "colors");
});

test("schedule order and confirmed semifinal winners determine the final fixtures", () => {
  let state = makeDraw(DEMO_ROSTER);
  for (const _slot of SLOTS) state = execute(state, { type: "pick" });
  for (const color of ["rojo", "verde", "azul", "negro"]) state = execute(state, { type: "color", color });
  assert.throws(() => execute(state, { type: "pairings", teams: [1, 2, 2, 4] }), /una vez/);
  state = execute(state, { type: "pairings", teams: [1, 2, 3, 4] });
  state = execute(state, { type: "schedule", times: ["09:00", "10:00", "11:00", "12:00"], swap: true });
  assert.deepEqual(state.pairings, [[3, 4], [1, 2]]);
  assert.throws(() => execute(state, { type: "score", index: 0, home: 1, away: 1 }), /desempate/);
  state = execute(state, { type: "score", index: 0, home: 1, away: 1, winner: 4 });
  state = execute(state, { type: "score", index: 1, home: 2, away: 0 });
  assert.deepEqual(fixtureTeams(state, 2), [3, 2]);
  assert.deepEqual(fixtureTeams(state, 3), [4, 1]);
  state = execute(state, { type: "score", index: 2, home: 1, away: 0 });
  state = execute(state, { type: "score", index: 3, home: 1, away: 3 });
  state = execute(state, { type: "finish" });
  assert.equal(state.done, true);
  assert.equal(execute(state, { type: "undo" }).done, false);
});
