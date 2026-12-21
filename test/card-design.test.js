import test from "node:test";
import assert from "node:assert/strict";
import {CARD, cardLettering, photoOf} from "../app/card-design.js";

const player={id:1, name:"Andrés Ignacio Mamani Rivas", position:"medio", cardStats:[98,76,54,32,10,89]};

test("la tarjeta respeta la abreviación del nombre y agrupa tres atributos por columna",()=>{
  const {words,numbers}=cardLettering(player);
  assert.equal(words[1].text,"ANDRÉS MAMANI RIVAS");
  assert.deepEqual(words.slice(2).map(w=>w.text),["RIT","TIR","PAS","REG","DEF","FÍS"]);
  assert.deepEqual(words.slice(2).map(w=>w.x<CARD.width/2),[true,true,true,false,false,false]);
  assert.equal(numbers.length,14);
  assert.ok(numbers.every(n=>n.path));
});

test("los arqueros conservan sus atributos y los apellidos largos caben completos",()=>{
  const {words}=cardLettering({...player,position:"arquero",name:"Cristopher Marcelo Ignacio Soto Palma"});
  assert.deepEqual(words.map(w=>w.text),["ARQ","CRISTOPHER","SOTO PALMA","EST","MAN","SAQ","REF","VEL","POS"]);
  assert.ok(words.every(w=>w.x-w.width/2>0 && w.x+w.width/2<CARD.width));
});

test("sin foto se usa la silueta y la demo solo toma las fotos de la demo",()=>{
  assert.equal(photoOf(player,null),undefined);
  const official={...player,photo:"/perfil.webp"};
  assert.equal(photoOf(official,{}),undefined);
  assert.equal(photoOf(official,{1:"/demo.webp"}),"/demo.webp");
  assert.equal(photoOf(official,null),"/perfil.webp");
});
