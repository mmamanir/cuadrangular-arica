const FIELD = ["Ritmo", "Tiro", "Pase", "Regate", "Defensa", "Físico"];
const particles = new Set(["de","del","la","las","los","da","das","dos","van","von","san","santa"]);

export function cardLines({name,cardName}) {
  const [first,...parts]=(cardName || name).trim().split(/\s+/);
  if (cardName || parts.length<=2) return [first,parts.join(" ")];
  let start=parts.length;
  for (let i=0;i<2 && start>0;i++) {
    start--;
    while (start>0 && particles.has(parts[start-1].toLowerCase())) start--;
  }
  return [first,parts.slice(start).join(" ")];
}

// Use a single surname in the narrow wheel sectors. Keep compound surnames
// together, and expand a label only when needed to identify the player.
export function wheelNames(players) {
  const names=players.map(player=>{
    const [first,last]=cardLines(player);
    const parts=last.split(" ");
    let i=0;
    while (i+1<parts.length && particles.has(parts[i].toLowerCase())) i++;
    return [first,...parts.slice(0,i+1)].join(" ").trim();
  });
  const key=name=>name.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
  const keys=names.map(key);
  return names.map((name,index)=>keys.indexOf(keys[index])===keys.lastIndexOf(keys[index]) ? name : players[index].name);
}

const KEEPER = ["Estirada", "Manejo", "Saque", "Reflejos", "Velocidad", "Posición"];
export function cardAbbreviations(position) {
  return position === "arquero" ? ["EST","MAN","SAQ","REF","VEL","POS"] : ["RIT","TIR","PAS","REG","DEF","FÍS"];
}

export const cardPosition = {arquero:"ARQ",defensa:"DEF",medio:"MED",delantero:"DEL"};

const BASE = {
  arquero: [76, 75, 70, 79, 58, 75],
  defensa: [67, 47, 65, 62, 79, 77],
  medio: [69, 65, 78, 76, 64, 68],
  delantero: [78, 80, 65, 75, 44, 69],
};

export function rollCardStats(position, level, randomIndex) {
  const adjustment = (level - 6) * 3;
  return BASE[position].map((base) =>
    Math.min(99, Math.max(1, base + adjustment + randomIndex(15) - 7)),
  );
}

// Assign a reproducible portrait to draws saved before cards were introduced.
function legacySeed(player) {
  let value = player.id;
  for (const c of player.name) value = Math.imul(value, 31) + c.codePointAt(0);
  return value >>> 0;
}

export function cardFor(player) {
  let seed = player.cardSeed ?? legacySeed(player);
  function sample(limit) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * limit);
  }
  const portrait = sample(16);
  const labels = player.position === "arquero" ? KEEPER : FIELD;
  const stats = BASE[player.position].map((base, index) => ({
    label: labels[index], value: player.cardStats?.[index] ?? base + sample(19) - 9,
  }));
  const average = Math.round(stats.reduce((sum, stat) => sum + stat.value, 0) / stats.length);
  return { portrait, stats, average };
}
