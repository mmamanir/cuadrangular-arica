import { useEffect, useRef, useState } from "react";
import { FastForward, Shirt } from "lucide-react";
import { POSITIONS, TEAM_IDS, teamName } from "../lib/tournament";
import { PlayerCard } from "./player-card";
import { TeamsBoard } from "./scoreboard";
import { CopyTeams } from "./organizer-summary";
import "./team-show.css";

const TEAM_MS = 4000;
const CELEBRATION_MS = 3000;

function Lineup({state,team}) {
  return <div className="show-lineup" key={team}>
    <h2>{teamName(state,team)} <small>4-4-2</small></h2>
    {POSITIONS.map(position=><div key={position.id} className="show-row">
      {state.picks.filter(p=>p.team===team && p.position===position.id).map(player=>
        <div className="show-player" key={player.id} title={player.name}>
          <PlayerCard player={player} team={teamName(state,team)}/>
          <span>{player.name}</span>
        </div>)}
    </div>)}
  </div>;
}

export function TeamShow({state,live,practice,demo,busy,execute,offset}) {
  const frame=useRef(null);
  const [now,setNow]=useState(Date.now);
  const [revealedAt,setRevealedAt]=useState(null);
  const [reduced]=useState(()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const last=state.picks.at(-1);
  const wheel=last.presentation==="wheel";
  const start=typeof state.closing==="number" ? state.closing : 0;
  const elapsed=now+offset-(revealedAt ?? start)-(wheel ? 0 : CELEBRATION_MS);
  const index=Math.max(wheel ? 0 : -1,Math.floor(elapsed/TEAM_MS));
  const summary=!start || index>=TEAM_IDS.length || reduced;
  useEffect(()=>{
    if (summary || (index<0 && !revealedAt)) return;
    const timer=setTimeout(()=>setNow(Date.now()),Math.max(20,(index+1)*TEAM_MS-elapsed));
    return ()=>clearTimeout(timer);
  },[summary,index,elapsed,revealedAt]);
  useEffect(()=>{
    if (!live) frame.current?.scrollIntoView({block:"nearest",behavior:"instant"});
  },[live,summary]);
  if (summary) return <section className="team-summary" ref={frame}>
    <div className="show-head">
      <h2>Equipos completos</h2>
      {!live && <button className="primary" disabled={busy} onClick={()=>execute({type:"startColors"})}>
        <Shirt size={18}/> Continuar al sorteo de camisetas
      </button>}
    </div>
    {!live && <CopyTeams state={state} practice={practice}/>}
    <TeamsBoard state={state} practice={practice} demo={demo} initialStats/>
  </section>;
  return <section ref={frame} className="team-show" aria-live="polite">
    {index<0 ? <div className="show-celebration">
      {revealedAt && <div className="final-confetti" aria-hidden="true">{Array.from({length:48},(_,i)=>
        <i key={i} style={{left:(i*37%100)+"%",animationDelay:(i%11)*95+"ms"}}/>)}</div>}
      <div className={revealedAt?"is-emerging":undefined}>
        <PlayerCard player={last} team={teamName(state,last.team)} onReady={()=>{
          if(revealedAt) return;
          const time=Date.now();
          setNow(time);
          setRevealedAt(time+offset);
        }}/>
      </div>
      <h2>¡Los cuatro equipos están completos!</h2>
      <p>{last.name} · {teamName(state,last.team)}</p>
    </div> : <Lineup state={state} team={TEAM_IDS[index]}/>}
    {!live && <button className="secondary" disabled={busy} onClick={()=>execute({type:"skipShow"})}>
      <FastForward size={16}/> Saltar presentación
    </button>}
  </section>;
}
