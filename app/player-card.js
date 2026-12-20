import { Mountain } from "lucide-react";
import { cardFor } from "../lib/player-card";
import { eventTitle } from "../lib/event";
import { useContext, createContext } from "react";

export const DemoPhotos = createContext(null);
const positions = {arquero:"ARQ",defensa:"DEF",medio:"MED",delantero:"DEL"};

export function Portrait({ index, player }) {
  const demo = useContext(DemoPhotos);
  const src = demo ? demo[player.id] : player.photo;
  if (src) return <img className="real-face" src={src} alt="" />;
  if (!demo) return <svg className="real-face" viewBox="0 0 100 100" aria-hidden="true" fill="#302318">
    <ellipse cx="50" cy="40" rx="23" ry="31"/><path d="M5 100 Q5 68 50 65 Q95 68 95 100"/></svg>;
  const x = (index % 4) * 100 / 3;
  const y = Math.floor(index / 4) * 100 / 3;
  return <span aria-hidden="true" className="card-portrait" style={{ backgroundPosition: x+"% "+y+"%" }} />;
}

export function PlayerCard({ player, team }) {
  const { portrait, stats, average } = cardFor(player);
  const labels = player.position === "arquero" ? ["EST","MAN","SAQ","REF","VEL","POS"] : ["RIT","TIR","PAS","REG","DEF","FÍS"];
  const name = player.name.length > 24 ? player.name.split(" ").map((part,i,a)=>i===0 || i===a.length-1 ? part : "").filter(Boolean).join(" ") : player.name;
  return <article className="pacific-card" aria-label={"Carta de "+player.name+" · "+team}>
    <div className="gold-face"><Portrait player={player} index={portrait} /></div>
    <div className="gold-rating">{average}<small>{positions[player.position]}</small>
      <img src="/club.png" alt="Fútbol 2.0 SUD"/></div>
    <svg className="gold-name" viewBox="0 0 200 30" role="img" aria-label={player.name}>
      <text x="100" y="24" textAnchor="middle" textLength={name.length > 14 ? 180 : undefined} lengthAdjust="spacingAndGlyphs">{name}</text>
    </svg>
    <dl className="gold-stats">{stats.map(({label,value},i)=><div key={label}>
      <dt title={label}>{labels[i]}</dt><dd>{value}</dd></div>)}</dl>
    <span className="flag-cl" aria-label="Chile">★</span>
  </article>;
}

export function SealedPack() {
  return <div aria-hidden="true" className="sealed-pack">
    <div className="pack-tear" />
    <div className="pack-art"><Mountain size={43} strokeWidth={1.15} /><b>{eventTitle}</b></div>
  </div>;
}
