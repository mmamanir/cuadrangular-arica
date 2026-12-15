import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DEMO_ROSTER } from "../lib/demo-roster.js";
import { readRoster } from "../lib/workbook.js";
import { cardFor, rollCardStats } from "../lib/player-card.js";
import {
  applyCommand, eligibleForSlot, fixtureTeams, makeDraw, publicDraw, SLOTS,
  stageOf, TEAM_IDS,
} from "../lib/tournament.js";

const first = () => 0;
const execute = (state, command) => applyCommand(state, command, first);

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

test("the downloadable Excel is the same roster as the demo", async () => {
  const bytes = await readFile(new URL("../public/demo-jugadores.xlsx", import.meta.url));
  const file = new File([bytes], "demo-jugadores.xlsx");
  assert.deepEqual(await readRoster(file), DEMO_ROSTER);
});

test("every team receives exactly one player from every position and pot", () => {
  let state = makeDraw(DEMO_ROSTER);
  assert.throws(() => execute(state, { type: "pick", id: eligibleForSlot(state)[0].id + 20 }), /no está disponible/);
  const physicalPick = eligibleForSlot(state)[0].id;
  state = execute(state, { type: "pick", id: physicalPick });
  assert.equal(state.picks[0].id, physicalPick);
  assert.equal(execute(state, { type: "undo" }).picks.length, 0);
  for (const slot of SLOTS.slice(1)) {
    state = execute(state, { type: "pick" });
    const { position, pot, team } = state.picks.at(-1);
    assert.deepEqual({ position, pot, team }, slot);
  }
  assert.equal(new Set(state.picks.map(({ id }) => id)).size, 44);
  TEAM_IDS.forEach((team) => assert.equal(state.picks.filter((pick) => pick.team === team).length, 11));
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
