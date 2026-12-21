import test from "node:test";
import assert from "node:assert/strict";
import {wheelNames} from "../lib/player-card.js";

test("la ruleta conserva los apellidos compuestos y distingue nombres que coinciden",()=>{
  const players=[
    {name:"Carlos Eduardo Del Río Pérez"},
    {name:"Ana"},
    {name:"Sebastián López Silva"},
    {name:"Sebastian Lopez García"},
    {name:"Luis Martín González Flores",cardName:"Lucho González"}
  ];
  assert.deepEqual(wheelNames(players),["Carlos Del Río","Ana","Sebastián López Silva","Sebastian Lopez García","Lucho González"]);
});
