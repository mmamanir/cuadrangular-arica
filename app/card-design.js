import {cardAbbreviations, cardFor, cardLines, cardPosition} from "../lib/player-card.js";

// Shared coordinates for the responsive SVG and the printable PNG.
export const CARD = {
  width:600, height:954, color:"#302c0f", font:"Oswald Variable",
  foil:"/carta-oro.svg", silhouette:"/silueta.svg",
  club:{x:81,y:389,size:94}, face:{x:168,y:78,size:432},
};

export function photoOf(player,demo) {
  return demo ? demo[player.id] : player.photo;
}

// Tall scoreboard numerals, drawn on a 42 × 100 grid.
const digits = [
  "M21 0Q42 0 42 28V72Q42 100 21 100Q0 100 0 72V28Q0 0 21 0ZM21 11Q12 11 12 28V72Q12 89 21 89Q30 89 30 72V28Q30 11 21 11Z",
  "M7 12Q16 8 21 1H30V99H18V20L7 26Z",
  "M1 29V25Q1 0 21 0Q41 0 41 24C41 47 18 70 13 88H41V99H0V90C5 65 29 43 29 24Q29 11 21 11Q13 11 13 25V29Z",
  "M1 26Q1 0 21 0Q41 0 41 24Q41 42 31 47Q42 51 42 72Q42 100 21 100Q0 100 0 72H12Q12 89 21 89Q30 89 30 72Q30 54 19 54H15V43H19Q29 43 29 24Q29 11 21 11Q13 11 13 26Z",
  "M24 1H36V66H42V77H36V99H24V77H0V66ZM24 29 10 66H24Z",
  "M3 1H39V12H14L13 40Q17 35 24 35Q42 35 42 63V72Q42 100 21 100Q0 100 0 74H12Q12 89 21 89Q30 89 30 72V63Q30 46 21 46Q14 46 12 55H1Z",
  "M32 1 15 40Q18 38 24 38Q42 38 42 68Q42 100 21 100Q0 100 0 68Q0 52 6 37L19 1ZM21 48Q12 48 12 68Q12 89 21 89Q30 89 30 68Q30 48 21 48Z",
  "M0 1H42V11L17 99H4L29 12H0Z",
  "M21 0Q41 0 41 25Q41 41 32 47Q42 51 42 73Q42 100 21 100Q0 100 0 73Q0 51 10 47Q1 41 1 25Q1 0 21 0ZM21 11Q13 11 13 26Q13 42 21 42Q29 42 29 26Q29 11 21 11ZM21 53Q12 53 12 71Q12 89 21 89Q30 89 30 71Q30 53 21 53Z",
  "M10 99 27 60Q24 62 18 62Q0 62 0 32Q0 0 21 0Q42 0 42 32Q42 48 36 63L23 99ZM21 52Q30 52 30 32Q30 11 21 11Q12 11 12 32Q12 52 21 52Z"
];

function nameWidth(value,size) {
  let units=0;
  for (const char of value) units+=/[MW]/.test(char) ? .64 : /[IÍ ]/.test(char) ? .23 : .46;
  return Math.min(536,Math.round(units*size));
}

export function cardLettering(player) {
  const {average,stats}=cardFor(player);
  const labels=cardAbbreviations(player.position);
  const numbers=[];
  const words=[];
  function number(value,center,y,width,height) {
    const chars=String(value).split("");
    const sx=width/(chars.length*50-8);
    chars.forEach((digit,i)=>numbers.push({path:digits[digit],x:center-width/2+i*50*sx,y,sx,sy:height/100}));
  }
  function word(text,x,y,size,width,weight) {
    words.push({text,x,y,size,width,weight});
  }
  number(average,128,102,90,100);
  word(cardPosition[player.position],128,269,61,86,400);
  const lines=cardLines(player).filter(Boolean).map(line=>line.toUpperCase());
  const name=lines.join(" ");
  if (name.length>20 && lines.length>1) {
    lines.forEach((line,i)=>word(line,300,558+45*i,43,nameWidth(line,43),600));
  } else {
    const size=name.length>15 ? 67 : 76;
    word(name,300,565+size*.4,size,nameWidth(name,size),600);
  }
  stats.forEach(({value},i)=>{
    const x=i<3 ? 110 : 394;
    const y=645+(i%3)*71;
    number(value,x,y,49,48);
    word(labels[i],x+89,y+47,57,77,360);
  });
  return {numbers,words,average,stats};
}
