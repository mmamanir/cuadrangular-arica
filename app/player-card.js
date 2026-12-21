import { useContext, createContext, useState } from "react";
import { eventTitle } from "../lib/event";
import { positionLabel } from "../lib/tournament";
import { CARD, cardLettering, photoOf } from "./card-design";

export const DemoPhotos = createContext(null);

export function Portrait({ player }) {
  const demo = useContext(DemoPhotos);
  const [failed,setFailed] = useState(null);
  const src = photoOf(player,demo);
  if (!src || failed===src) return <img className="real-face silhouette" src={CARD.silhouette} alt=""/>;
  return <img className="real-face" src={src} onError={()=>setFailed(src)} alt=""/>;
}

export function PlayerCard({ player, team }) {
  const {numbers,words,stats,average}=cardLettering(player);
  const description=stats.map(({label,value})=>label+" "+value).join(", ");
  const {face,club,width,height}=CARD;
  return <article className="pacific-card" aria-label={`Carta de ${player.name} · ${positionLabel(player.position)} · ${team} · Media ${average} · ${description}`}>
    <img className="card-foil" src={CARD.foil} alt=""/>
    <div className="gold-face" style={{left:face.x/width*100+"%",bottom:(height-face.y-face.size)/height*100+"%",width:face.size/width*100+"%"}}>
      <Portrait player={player}/>
    </div>
    <svg className="gold-type" viewBox={`0 0 ${width} ${height}`} fill={CARD.color} aria-hidden="true">
      <image href="/club.webp" x={club.x} y={club.y} width={club.size} height={club.size}/>
      {numbers.map(({path,x,y,sx,sy},i)=>
        <path key={i} d={path} transform={`translate(${x} ${y}) scale(${sx} ${sy})`} fillRule="evenodd"/>)}
      {words.map(({text,x,y,size,width,weight},i)=>
        <text key={i} x={x} y={y} fontSize={size} fontWeight={weight} textAnchor="middle"
          textLength={width} lengthAdjust="spacingAndGlyphs">{text}</text>)}
    </svg>
  </article>;
}

export function SealedPack({title=eventTitle}) {
  return <div aria-hidden="true" className="sealed-pack">
    <div className="pack-tear" />
    <div className="pack-art">
      <img src="/club.webp" alt=""/>
      <b className={title.length>30?"pack-long":""}>{title}</b>
      <small>Arica · Chile</small>
    </div>
  </div>;
}
