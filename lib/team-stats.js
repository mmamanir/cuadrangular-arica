import { cardFor } from "./player-card.js";

const mean = values => values.length ? values.reduce((sum,x)=>sum+x,0)/values.length : null;
const rounded = n => n == null ? null : Math.round(n*10)/10;
const gap = values => Math.max(...values)-Math.min(...values);

// Only release a completed tournament summary. Successive partial averages
// would disclose the last player's rating by subtraction.
export function finalSummary(picks, ids, total) {
  if (picks.length !== total) return null;
  const teams = ids.map(id=>picks.filter(p=>p.team===id));
  if (teams.some(team=>team.length!==total/ids.length)) return null;
  const ages = teams.map(team=>{
    const values=team.map(p=>p.age).filter(Number.isInteger);
    return values.length<3 ? null : {count:values.length,average:rounded(mean(values)),
      min:Math.min(...values),max:Math.max(...values)};
  });
  if (!picks.every(p=>Number.isInteger(p.level))) return {ages};
  const averages = teams.map(team=>mean(team.map(p=>p.level)));
  const spread = teams.map((team,i)=>team.reduce((sum,p)=>sum+(p.level-averages[i])**2,0));
  const difference = rounded(gap(averages)*10);
  return {ages,difference,balanced:ids.filter((_,i)=>Math.abs(spread[i]-Math.min(...spread))<1e-8)};
}

export function cardSummary(players,positions) {
  const cards=players.map(p=>({...cardFor(p),position:p.position}));
  const average=list=>rounded(mean(list.map(c=>c.average)));
  const field=cards.filter(c=>c.position!=="arquero");
  return {
    rating:average(cards),
    lines:positions.map(pos=>average(cards.filter(c=>c.position===pos.id))),
    skills:field[0]?.stats.map(({label},i)=>({label,value:Math.round(mean(field.map(c=>c.stats[i].value)))}))
  };
}

export function balanceLabel(value) {
  if (value==null) return "Sin valoración";
  return value<=3 ? "Muy equilibrado" : value<=6 ? "Equilibrado" :
    value<=10 ? "Diferencia moderada" : "Diferencia considerable";
}
