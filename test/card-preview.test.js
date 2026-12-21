import test from "node:test";
import assert from "node:assert/strict";
import { makeDraw, publicDraw } from "../lib/tournament.js";
import { DEMO_ROSTER } from "../lib/demo-roster.js";
import { executeDraw, rosterWithStats, selectDraw } from "../lib/environments.js";

test("las cartas privadas coinciden al revelarse en el sorteo oficial",()=>{
  for (const presentation of ["wheel","packs"]) {
    const draw={...makeDraw(DEMO_ROSTER),presentation,photoScope:"evento"};
    let state=draw;
    const preview=rosterWithStats(draw);
    assert.ok(!JSON.stringify(publicDraw({...draw,roster:preview})).includes("cardStats"));
    const command=presentation==="wheel" ? {type:"pick"} : {type:"pickBatch",count:"all"};
    while(selectDraw(state).picks.length<44) {
      state=executeDraw(state,command,n=>n-1,"scope");
    }
    for(const p of publicDraw(selectDraw(state)).picks) {
      assert.deepEqual(p.cardStats,preview.find(row=>row.id===p.id).cardStats);
      assert.equal(p.level,undefined);
    }
  }
});
