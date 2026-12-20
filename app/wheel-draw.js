import { useEffect, useRef, useState } from "react";
import { RotateCw, Shirt, SquareUserRound } from "lucide-react";
import { drawPresentation, SLOTS, positionLabel, teamName, wheelPool } from "../lib/tournament";
import { PlayerCard } from "./player-card";
import "./wheel.css";

const SPIN_MS = 3150;
const STOP_MS = 720;
const CARD_MS = 2750;
export const WHEEL_PLAYBACK_MS = SPIN_MS + STOP_MS + CARD_MS;
const PEG_COUNT = 24;
const SECTORS = ["#1563a0", "#a72848", "#087566", "#573498"];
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
  const stop = winnerIndex < 0 ? 0 : 5 * 360 - (winnerIndex + 0.5) * arc;
  const sectors = pool.map((player, i) => {
    const color = landed && player.id === winner.id ? "#bc7d1e" : SECTORS[i];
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

  return <div ref={wheel} className="name-wheel" aria-label="Nombres del bombo">
    <div className="wheel-pointer" aria-hidden="true"><i/></div>
    <div className="wheel-disc">
      <div className="wheel-face" style={{ background: "conic-gradient(" + sectors.join(", ") + ")" }}>
        {pool.map((player, index) => {
          const angle = (index + 0.5) * arc * Math.PI / 180;
          const selected = landed && player.id === winner.id;
          return <div key={player.id} className="wheel-sector">
            {pool.length > 1 && <i className="wheel-divider" style={{transform:"rotate(" + index * arc + "deg)"}}/>}
            <span className={selected ? "wheel-name wheel-winner" : "wheel-name"}
              style={{left:(50 + Math.sin(angle) * 29) + "%", top:(50 - Math.cos(angle) * 29) + "%"}}
              title={player.name}>{player.name}</span>
          </div>;
        })}
      </div>
      <div className="wheel-pegs" aria-hidden="true">
        {Array.from({length:PEG_COUNT},(_,i) => <i key={i} style={{"--azimuth":i * 360 / PEG_COUNT + "deg"}}/>)}
      </div>
    </div>
    <div className="wheel-hub" aria-hidden="true"><img src="/club.png" alt=""/></div>
  </div>;
}

function CardEntrance({ player, team, replay }) {
  return <div className={replay ? "wheel-prize replay" : "wheel-prize"}>
    <div className="wheel-rays" aria-hidden="true"/>
    <div className="wheel-confetti" aria-hidden="true">
      {Array.from({length:32},(_,i) => <i key={i} style={{
        "--azimuth":i * 137.5 + "deg",
        "--travel":(45 + i % 5 * 7) + "cqi",
        "--delay":(i % 7) * 33 + "ms"
      }}/>)}
    </div>
    <div className="wheel-card"><PlayerCard player={player} team={team}/></div>
  </div>;
}

export function WheelStage({state,event,busy,draw,onFinish}) {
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

  useEffect(() => {
    if (eventKey === null) return;
    const reduced = reducedMotion();
    const land = setTimeout(() => setPhase({key:eventKey,name:"landed"}), reduced ? 0 : SPIN_MS);
    const card = setTimeout(() => setPhase({key:eventKey,name:"card"}), reduced ? 0 : SPIN_MS + STOP_MS);
    const finish = setTimeout(() => {
      setPhase({key:eventKey,name:"ready"});
      onFinish?.(eventKey);
    }, reduced ? CARD_MS : WHEEL_PLAYBACK_MS);
    return () => { clearTimeout(land); clearTimeout(card); clearTimeout(finish); };
  },[eventKey,onFinish]);

  const result = (playing && !spinning) || cardVisible;
  const target = result ? latest : slot;
  const team = target && teamName(state,target.team);
  return <section className={"reveal wheel-stage phase-" + current + (cardVisible ? " with-card" : "")}
    style={{"--card-duration":CARD_MS + "ms"}} data-final={!nextSlot}
    aria-label="Ruleta de jugadores">
    <header><strong><i/>Ruleta de nombres</strong><span>{state.picks.length - (spinning ? 1 : 0)} / {SLOTS.length}</span></header>
    <div className="wheel-arena">
      <div className="wheel-scene">
        {!!pool.length && <NameWheel key={playing ? eventKey : "ready"} pool={pool}
          winner={playing ? latest : null} landed={playing && !spinning}/>}
        {cardVisible && latest && <CardEntrance player={latest} team={team} replay={reviewing || !playing}/>}
      </div>
      <div className="wheel-info">
        {target && <div className="wheel-target">
          <span>{positionLabel(target.position)} · Bombo {target.pot}</span>
          <h3><Shirt aria-hidden="true"/>{team}</h3>
        </div>}
        <div className="wheel-caption" role="status" aria-live="polite" aria-atomic="true">
          {spinning ? <strong>Girando…</strong> : result ? <>
            <small>{slot ? "Jugador asignado" : "Reparto completo"}</small>
            <strong>{latest.name}</strong>
          </> : latest ? <>
            <small>Última incorporación</small>
            <strong>{latest.name}</strong>
            <span>{teamName(state,latest.team)}</span>
          </> : <span>{pool.length} jugadores en el bombo</span>}
        </div>
        {slot && <div className="wheel-actions">
          {draw && !reviewing && <button className="primary wheel-button" disabled={busy || playing || !pool.length} onClick={draw}>
            <RotateCw size={18} aria-hidden="true"/> Girar ruleta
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
