import { useEffect, useState } from "react";
import { RotateCw } from "lucide-react";
import { drawPresentation, SLOTS, positionLabel, teamName, wheelPool } from "../lib/tournament";
import "./wheel.css";

const SPIN_MS = 2200;
const HOLD_MS = 1000;
const SECTOR_COLORS = ["#184b65","#943447","#356249","#58478a"];

function NameWheel({pool,winner,animate,landed,eventKey,onLanded}) {
  const arc=360/pool.length;
  const winnerIndex=pool.findIndex(player=>player.id===winner?.id);
  const stopAngle=winnerIndex<0 ? 0 : 360*5-(winnerIndex+.5)*arc;
  const gradient=pool.map((_,index)=>
    `${SECTOR_COLORS[index]} ${index*arc}deg ${(index+1)*arc}deg`
  ).join(", ");
  return <div className="name-wheel" aria-label="Nombres pendientes en este bombo">
    <div className="wheel-pointer" aria-hidden="true"/>
    <div key={eventKey ?? "ready"} className={`wheel-disc${animate ? " wheel-turning" : ""}`}
      style={{background:pool.length===1 ? SECTOR_COLORS[0] : `conic-gradient(${gradient})`,
        "--stop":`${stopAngle}deg`,"--spin-duration":`${SPIN_MS}ms`}}
      onAnimationEnd={event=>{
        if (event.target===event.currentTarget && event.animationName==="wheel-spin") onLanded();
      }}>
      {pool.map((player,index)=>{
        const angle=(index+.5)*arc*Math.PI/180;
        return <span className={`wheel-name${landed && winner?.id===player.id ? " wheel-winner" : ""}`} key={player.id}
          style={{left:`${50+Math.sin(angle)*27}%`,top:`${50-Math.cos(angle)*27}%`}}
          title={player.name}>{player.name}</span>;
      })}
      <span className="wheel-hub" aria-hidden="true">⚽</span>
    </div>
  </div>;
}

export function WheelStage({state,event,busy,draw,onFinish}) {
  const [landed,setLanded]=useState(null);
  const [completed,setCompleted]=useState(null);
  const eventKey=event?.type==="player" && drawPresentation(event.player.presentation)==="wheel" ? event.key : null;
  const showingResult=eventKey!==null && completed!==eventKey;
  const spinning=showingResult && landed!==eventKey;

  useEffect(()=>{
    if (eventKey===null) return;
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      const timer=setTimeout(()=>setLanded(eventKey),0);
      return ()=>clearTimeout(timer);
    }
    // Keep the controls usable if a browser interrupts the CSS animation.
    const fallback=setTimeout(()=>setLanded(eventKey),SPIN_MS+800);
    return ()=>clearTimeout(fallback);
  },[eventKey]);

  useEffect(()=>{
    if(eventKey===null || landed!==eventKey) return;
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finish=setTimeout(()=>{
      setCompleted(eventKey);
      onFinish?.(eventKey);
    },reduced ? 0 : HOLD_MS);
    return ()=>clearTimeout(finish);
  },[eventKey,landed,onFinish]);

  const latest=state.picks.at(-1);
  const slot=showingResult ? event.player : SLOTS[state.picks.length];
  const pool=showingResult
    ? event.player.wheelPool ?? wheelPool(state,state.picks.length-1)
    : state.roster ? wheelPool(state) : state.wheelPool ?? [];
  return <section className="reveal wheel-stage" aria-label="Ruleta de jugadores">
    <header><strong>Ruleta de nombres</strong><span>{state.picks.length-(spinning ? 1 : 0)} / {SLOTS.length}</span></header>
    {slot && <div className="wheel-target">
      <strong>{positionLabel(slot.position)} · Bombo {slot.pot}</strong>
      <span>{teamName(state,slot.team)} · {pool.length} {pool.length===1 ? "jugador" : "jugadores"}</span>
    </div>}
    {!!pool.length && <NameWheel pool={pool} winner={showingResult ? latest : null} animate={showingResult}
      landed={showingResult && !spinning} eventKey={showingResult ? eventKey : null} onLanded={()=>setLanded(eventKey)}/>}
    <div className="wheel-caption" role="status" aria-live="polite">
      {spinning ? <strong>Girando…</strong> : latest ? <>
        <small>{showingResult ? "Jugador asignado" : "Última incorporación"}</small>
        <strong>{latest.name}</strong>
        <span>{positionLabel(latest.position)} · {teamName(state,latest.team)}</span>
      </> : <strong>Listo para girar</strong>}
      {!slot && <span>Reparto de jugadores completo</span>}
    </div>
    {draw && <button className="primary wheel-button" disabled={busy || showingResult || !pool.length} onClick={draw}>
      <RotateCw size={18} aria-hidden="true"/> Girar ruleta · 1 jugador
    </button>}
  </section>;
}
