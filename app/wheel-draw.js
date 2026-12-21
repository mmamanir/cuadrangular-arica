import { useEffect, useRef, useState } from "react";
import { RotateCw, Shirt, SquareUserRound } from "lucide-react";
import { drawPresentation, SLOTS, positionLabel, teamName, wheelPool } from "../lib/tournament";
import { PlayerCard } from "./player-card";
import {wheelNames} from "../lib/player-card";
import "./wheel.css";

import { WHEEL_SPIN_MS as SPIN_MS, WHEEL_STOP_MS as STOP_MS, WHEEL_CARD_MS as CARD_MS,
  LAST_PLACE_MS, WHEEL_PLAYBACK_MS } from "../lib/tournament";
const PEG_COUNT = 24;
const SECTORS = ["#185a89", "#962b49", "#096956", "#473983"];
const positions = {arquero:"Arqueros",defensa:"Defensas",medio:"Mediocampistas",delantero:"Delanteros"};
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Match the velocity where the short push ends and the long coast begins.
function spinProgress(t) {
  const push = 0.14;
  const drag = 3;
  const speed = 1 / (push / 2 + (1 - push) / drag);
  if (t < push) return speed * t * t / (2 * push);
  return 1 - speed * (1 - push) / drag * Math.pow((1 - t) / (1 - push), drag);
}

function NameWheel({ pool, winner, landed }) {
  const wheel = useRef(null);
  const arc = 360 / pool.length;
  const winnerIndex = pool.findIndex(player => player.id === winner?.id);
  const labels = wheelNames(pool);
  const stop = winnerIndex < 0 ? 0 : 5 * 360 - (winnerIndex + 0.5) * arc;
  const sectors = pool.map((player, i) => {
    const color = landed && player.id === winner.id ? "#bc7d1e" : SECTORS[i % SECTORS.length];
    return color + " " + i * arc + "deg " + (i + 1) * arc + "deg";
  });

  useEffect(() => {
    const element = wheel.current;
    let frame;
    const start = performance.now();
    function turn(now) {
      const progress = Math.min(1, Math.max(0, (now - start) / SPIN_MS));
      const rotation = stop * spinProgress(progress);
      const peg = rotation / (360 / PEG_COUNT) % 1;
      // The pawl bends as a peg passes, then springs back into the gap.
      const flex = peg < 0.38 ? Math.sin(peg * Math.PI / 0.38) : 0;
      element.style.setProperty("--rotation", rotation + "deg");
      element.style.setProperty("--flex", (progress === 1 ? 0 : -19 * flex) + "deg");
      if (progress < 1) frame = requestAnimationFrame(turn);
    }
    if (!stop || reducedMotion() || landed) turn(start + SPIN_MS);
    else frame = requestAnimationFrame(turn);
    return () => cancelAnimationFrame(frame);
  }, [stop, landed]);

  return <div ref={wheel} className={pool.length > 4 ? "name-wheel radial-names" : "name-wheel"} aria-label="Nombres de la posición">
    <div className="wheel-pointer" aria-hidden="true"><i/></div>
    <div className="wheel-disc">
      <div className="wheel-face" style={{ background: "conic-gradient(" + sectors.join(", ") + ")" }}>
        {pool.map((player, index) => {
          const degrees = (index + 0.5) * arc;
          const angle = degrees * Math.PI / 180;
          const radius = pool.length > 4 ? 31 : 29;
          const selected = landed && player.id === winner.id;
          const label=labels[index];
          return <div key={player.id} className="wheel-sector">
            {pool.length > 1 && <i className="wheel-divider" style={{transform:"rotate(" + index * arc + "deg)"}}/>}
            <span className={selected ? "wheel-name wheel-winner" : "wheel-name"}
              style={{left:(50 + Math.sin(angle) * radius) + "%", top:(50 - Math.cos(angle) * radius) + "%",
                "--label-angle":(degrees > 180 ? degrees + 90 : degrees - 90) + "deg"}}
              title={player.name}>{pool.length > 4 ?
                <svg viewBox="0 0 120 21" aria-label={player.name}>
                  <text x="60" y="16" textAnchor="middle" textLength={label.length > 12 ? 116 : undefined}
                    lengthAdjust="spacingAndGlyphs">{label}</text>
                </svg> : label}</span>
          </div>;
        })}
      </div>
      <div className="wheel-pegs" aria-hidden="true">
        {Array.from({length:PEG_COUNT},(_,i) => <i key={i} style={{"--azimuth":i * 360 / PEG_COUNT + "deg"}}/>)}
      </div>
    </div>
    <div className="wheel-hub" aria-hidden="true"><img src="/club.webp" alt=""/></div>
  </div>;
}

function CardEntrance({ player, team, replay, visible, onReady }) {
  return <div style={visible?undefined:{display:"none"}} className={replay ? "wheel-prize replay" : "wheel-prize"}>
    <div className="wheel-rays" aria-hidden="true"/>
    <div className="wheel-confetti" aria-hidden="true">
      {Array.from({length:32},(_,i) => <i key={i} style={{
        "--azimuth":i * 137.5 + "deg",
        "--travel":(45 + i % 5 * 7) + "cqi",
        "--delay":(i % 7) * 33 + "ms"
      }}/>)}
    </div>
    <div className="wheel-card"><PlayerCard player={player} team={team} onReady={onReady}/></div>
  </div>;
}

export function WheelStage({state,event,busy,draw,onFinish,onDisplay}) {
  const [phase,setPhase] = useState(null);
  const [review,setReview] = useState(null);
  const eventKey = event?.type === "player" && drawPresentation(event.player.presentation) === "wheel" ? event.key : null;
  const current = eventKey === null ? "ready" : phase?.key === eventKey ? phase.name : "spin";
  const playing = current !== "ready";
  const spinning = current === "spin";
  const latest = state.picks.at(-1);
  const reviewing = !playing && latest && review === latest.cardSeed;
  const nextSlot = SLOTS[state.picks.length];
  const slot = playing ? event.player : nextSlot;
  const cardVisible = current === "card" || reviewing || !slot;
  const pool = playing
    ? event.player.wheelPool ?? wheelPool(state,state.picks.length-1)
    : state.roster ? wheelPool(state) : state.wheelPool ?? [];
  const automatic = eventKey !== null && event.player.position !== nextSlot?.position;
  const [loadedKey,setLoadedKey]=useState(null);
  const cardReady=loadedKey===eventKey;
  const final = !nextSlot && current === "card" && cardReady;

  useEffect(() => {
    if (eventKey === null) return;
    const reduced = reducedMotion();
    const duration = automatic ? LAST_PLACE_MS : reduced ? CARD_MS : WHEEL_PLAYBACK_MS;
    const land = automatic ? null : setTimeout(() => setPhase({key:eventKey,name:"landed"}), reduced ? 0 : SPIN_MS);
    const card = setTimeout(() => setPhase({key:eventKey,name:"card"}), duration-CARD_MS);
    return () => { clearTimeout(land); clearTimeout(card); };
  },[eventKey,automatic]);

  useEffect(()=>{
    if(current!=="card" || !cardReady) return;
    onDisplay?.(CARD_MS);
    const finish = setTimeout(() => {
      setPhase({key:eventKey,name:"ready"});
      onFinish?.(eventKey);
    }, CARD_MS);
    return () => clearTimeout(finish);
  },[current,cardReady,eventKey,onFinish,onDisplay]);

  const result = (playing && !spinning) || cardVisible;
  const target = result ? latest : slot;
  const team = result && target ? teamName(state,target.team) : null;
  return <section className={"reveal wheel-stage phase-" + current + (cardVisible ? " with-card" : "")}
    style={{"--card-duration":CARD_MS + "ms"}} data-final={!nextSlot}
    aria-label="Ruleta de jugadores">
    <header><strong><i/>Ruleta de nombres</strong><span>{state.picks.length - (spinning ? 1 : 0)} / {SLOTS.length}</span></header>
    <div className="wheel-arena">
      <div className="wheel-scene">
        {automatic && spinning && <div className="last-place"><img src="/club.webp" alt=""/><strong>Última plaza de {positions[slot.position].toLowerCase()}</strong></div>}
        {pool.length>1 && <NameWheel key={playing ? eventKey : "ready"} pool={pool}
          winner={playing ? latest : null} landed={playing && !spinning}/>}
        {(cardVisible || playing) && latest && <CardEntrance key={eventKey} player={latest} team={teamName(state,latest.team)} visible={cardVisible} onReady={()=>setLoadedKey(eventKey)} replay={reviewing || !playing}/>}
      </div>
      <div className="wheel-info">
        {target && <div className="wheel-target">
          <span>{result ? positionLabel(target.position) : pool.length + " por sortear"}</span>
          <h3>{result ? <><Shirt aria-hidden="true"/>{team}</> : positions[target.position]}</h3>
        </div>}
        <div className="wheel-caption" role="status" aria-live="polite" aria-atomic="true">
          {spinning ? <strong>{automatic ? "Asignación automática" : "Girando…"}</strong> : result ? <>
            <small>{slot ? "Jugador asignado" : "Reparto completo"}</small>
            <strong>{latest.name}</strong>
            {final && <strong className="wheel-complete">¡Los cuatro equipos están completos!</strong>}
          </> : latest ? <>
            <small>Última incorporación</small>
            <strong>{latest.name}</strong>
            <span>{teamName(state,latest.team)}</span>
          </> : <span>Listo para girar</span>}
        </div>
        {final && <div className="final-confetti" aria-hidden="true">
          {Array.from({length:48},(_,i)=><i key={i} style={{left:(i*37%100)+"%",animationDelay:(i%11)*95+"ms"}}/>)}
        </div>}
        {slot && !(automatic && playing) && <div className="wheel-actions">
          {draw && !reviewing && <button className="primary wheel-button" disabled={busy || playing || !pool.length} onClick={draw}>
            <RotateCw size={18} aria-hidden="true"/> {pool.length===1 ? "Asignar última plaza" : "Girar ruleta"}
          </button>}
          {latest && !playing && <button type="button" className={reviewing ? "primary" : "secondary"} disabled={busy}
            onClick={()=>setReview(reviewing ? null : latest.cardSeed)}>
            <SquareUserRound size={17} aria-hidden="true"/>{reviewing ? "Ver ruleta" : "Ver carta"}
          </button>}
        </div>}
      </div>
    </div>
  </section>;
}
