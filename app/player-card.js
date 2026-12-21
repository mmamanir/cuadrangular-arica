import { useContext, createContext, useEffect, useRef, useState } from "react";
import { eventTitle } from "../lib/event";
import { positionLabel } from "../lib/tournament";
import { CARD, cardLettering, photoOf } from "./card-design";

export const DemoPhotos = createContext(null);
const PHOTO_TIMEOUT_MS=10000;
const FALLBACK_TIMEOUT_MS=3000;
export const MAX_CARD_WAIT_MS=PHOTO_TIMEOUT_MS+FALLBACK_TIMEOUT_MS;

export function Portrait({ player }) {
  const demo = useContext(DemoPhotos);
  const [failed,setFailed] = useState(null);
  const src = photoOf(player,demo);
  if (!src || failed===src) return <img className="real-face silhouette" src={CARD.silhouette} alt=""/>;
  return <img className="real-face" src={src} onError={()=>setFailed(src)} alt=""/>;
}

export function PlayerCard({ player, team, onReady }) {
  const demo=useContext(DemoPhotos);
  const src=photoOf(player,demo);
  // Never reuse the visible state of the previous player or photo version.
  return <CardFace key={src || "silhouette"} player={player} team={team} src={src} onReady={onReady}/>;
}

function CardFace({player,team,src,onReady}) {
  const content=useRef(null);
  const [fallback,setFallback]=useState(!src);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    let active=true;
    const images=Array.from(content.current.querySelectorAll("img"));
    const mask=new Image();
    mask.src="/card-shape.svg";
    const portrait=images.find(img=>img.classList.contains("real-face"));
    // Decode the mounted elements themselves. The photo endpoint is no-store.
    const assets=[...images.filter(img=>img!==portrait),mask].map(img=>img.decode());
    assets.push(document.fonts.load('600 76px "'+CARD.font+'"'),document.fonts.load('360 57px "'+CARD.font+'"'));
    const finish=()=>{if(active) setReady(true)};
    const fail=()=>{
      if(!active) return;
      if(fallback) finish();
      else setFallback(true);
    };
    const timer=setTimeout(fail,fallback ? FALLBACK_TIMEOUT_MS : PHOTO_TIMEOUT_MS);
    Promise.all([Promise.allSettled(assets),portrait.decode()]).then(finish,fail).finally(()=>clearTimeout(timer));
    return ()=>{active=false;clearTimeout(timer)};
  },[fallback]);
  useEffect(()=>{if(ready) onReady?.()},[ready,onReady]);
  const {numbers,words,stats,average}=cardLettering(player);
  const description=stats.map(({label,value})=>label+" "+value).join(", ");
  const {face,club,width,height}=CARD;
  return <article className="pacific-card" aria-busy={!ready} aria-label={`Carta de ${player.name} · ${positionLabel(player.position)} · ${team} · Media ${average} · ${description}`}>
    {!ready && <div className="card-wait" role="status"><i/>Cargando tarjeta…</div>}
    <div ref={content} className="card-content" style={{visibility:ready?"visible":"hidden"}}>
      <img className="card-foil" src={CARD.foil} alt=""/>
      <div className="gold-face" style={{left:face.x/width*100+"%",bottom:(height-face.y-face.size)/height*100+"%",width:face.size/width*100+"%"}}>
        <img className={fallback?"real-face silhouette":"real-face"} src={fallback?CARD.silhouette:src} alt=""/>
      </div>
      <img className="card-club" src="/club.webp" alt="" style={{left:club.x/width*100+"%",top:club.y/height*100+"%",width:club.size/width*100+"%"}}/>
      <svg className="gold-type" viewBox={`0 0 ${width} ${height}`} fill={CARD.color} aria-hidden="true">
        {numbers.map(({path,x,y,sx,sy},i)=>
          <path key={i} d={path} transform={`translate(${x} ${y}) scale(${sx} ${sy})`} fillRule="evenodd"/>)}
        {words.map(({text,x,y,size,width,weight},i)=>
          <text key={i} x={x} y={y} fontSize={size} fontWeight={weight} textAnchor="middle"
            textLength={width} lengthAdjust="spacingAndGlyphs">{text}</text>)}
      </svg>
    </div>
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
