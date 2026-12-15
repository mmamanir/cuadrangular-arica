import { Mountain } from "lucide-react";
import { cardFor } from "../lib/player-card";
import { positionLabel } from "../lib/tournament";

export function Portrait({ index }) {
  const x = (index % 4) * 100 / 3;
  const y = Math.floor(index / 4) * 100 / 3;
  return <span aria-hidden="true" className="card-portrait" style={{ backgroundPosition: `${x}% ${y}%` }} />;
}

export function PlayerCard({ player, team }) {
  const { portrait, stats, average } = cardFor(player);
  return <article className="pacific-card" aria-label={`Carta de ${player.name}`}>
    <div className="card-inner">
      <div className="card-photo">
        <Portrait index={portrait} />
        <div className="card-rating"><b>{average}</b><small>Media</small></div>
        <Mountain className="card-mark" aria-hidden size={22} />
      </div>
      <div className="card-identity"><span>{positionLabel(player.position)} · {team}</span>
        <strong>{player.name}</strong></div>
      <dl className="card-stats">{stats.map(({ label, value }) => <div key={label}>
        <dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <small className="card-note">Avatar y atributos ficticios</small>
    </div>
  </article>;
}

export function SealedPack() {
  return <div aria-hidden="true" className="sealed-pack">
    <div className="pack-tear" />
    <div className="pack-art"><Mountain size={43} strokeWidth={1.15} /><b>ARICA</b><span>CUADRANGULAR</span></div>
  </div>;
}
