import { useEffect, useRef, useState } from "react";
import { Check, ChevronsRight, FastForward, Shuffle, Zap } from "lucide-react";
import { BATCH_STEP_MS, BATCH_HOLD_MS, POSITIONS, TEAM_IDS, TOTAL, positionLabel, teamName } from "../lib/tournament";
import { cardFor } from "../lib/player-card";
import { Portrait } from "./player-card";
import "./quick-draw.css";

export function QuickDrawButtons({ assigned, mode, busy, execute }) {
  const dialog = useRef(null);
  const [count, setCount] = useState(10);
  const remaining = TOTAL - assigned;
  const amount = count === "all" ? remaining : Math.min(10, remaining);
  const complete = amount === remaining;
  function ask(value) {
    setCount(value);
    dialog.current.showModal();
  }
  return <div className="quick-draw">
    <button className="secondary" disabled={busy} onClick={() => ask(10)}>
      <Zap size={17}/> Sortear {Math.min(10, remaining)}
    </button>
    <button className="primary" disabled={busy} onClick={() => ask("all")}>
      <Shuffle size={17}/> Sortear todos
    </button>
    <dialog className="draw-confirm" ref={dialog} aria-labelledby="batch-question" aria-describedby="batch-detail">
      <small>{mode} · {assigned} de {TOTAL} asignados</small>
      <h2 id="batch-question">¿Sortear {amount === 1 ? "al último jugador" : (complete ? `a los ${amount} jugadores restantes` : `a ${amount} jugadores`)}?</h2>
      <p id="batch-detail">Se asignarán al azar según su posición y bombo. {complete
        ? "Los cuatro equipos quedarán completos y podrás sortear las camisetas."
        : `Quedarán ${remaining - amount} jugadores por sortear.`}</p>
      <div>
        <button className="secondary" onClick={() => dialog.current.close()}>Cancelar</button>
        <button className="primary" disabled={busy} onClick={() => {
          dialog.current.close();
          execute({ type: "pickBatch", count });
        }}>Confirmar sorteo</button>
      </div>
    </dialog>
  </div>;
}

const accents = ["#78e3ff", "#caff62", "#ffbb74", "#c8a6ff"];

function TeamArrival({ state, team, picks, latest }) {
  const players = picks.filter(p => p.team === team);
  const joined = latest.find(p => p.team === team);
  const last = players.at(-1);
  return <article className="arrival-team" style={{ "--club": accents[team - 1] }}>
    <header><strong>{teamName(state, team)}</strong><span>{players.length} / 11</span></header>
    <div className="arrival-field" aria-hidden="true">
      {POSITIONS.map(({ id, count }) => <div key={id} className="arrival-line">
        {Array.from({ length: count }, (_, index) => {
          const player = players.find(p => p.position === id && p.pot === index + 1);
          if (!player) return <span key={index} className="arrival-slot"/>;
          return <span key={player.id} className={player === joined ? "arrival-slot filled landed" : "arrival-slot filled"}>
            <Portrait player={player} index={cardFor(player).portrait}/>
          </span>;
        })}
      </div>)}
    </div>
    <footer key={last?.id} className={joined ? "arrival-new" : ""}>
      <strong>{last?.name || "Por asignar"}</strong>
      <small>{last ? positionLabel(last.position) : " "}</small>
    </footer>
  </article>;
}

export function QuickDrawShow({ state, start, mode, onFinish, onSkip }) {
  const dialog = useRef(null);
  const [reduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const end = state.picks.length;
  const [shown, setShown] = useState(reduced ? end : start);
  const complete = shown >= end;
  const picks = state.picks.slice(0, shown);
  const latest = picks.slice(Math.max(start, shown - TEAM_IDS.length));

  useEffect(() => {
    dialog.current.showModal();
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (complete) onFinish();
      else setShown(value => value + 1);
    }, complete ? BATCH_HOLD_MS : BATCH_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [shown, complete, onFinish]);

  return <dialog className="arrival-show" ref={dialog} aria-labelledby="arrival-title" onCancel={onSkip}>
    <div className="arrival-top">
      <div><small>{mode}</small>
        <h2 id="arrival-title">{complete ? (end === TOTAL ? "Equipos completos" : "Tanda completa") : "Sorteo rápido"}</h2>
      </div>
      <strong>{shown} <span>/ {TOTAL}</span></strong>
    </div>
    <progress aria-label="Jugadores asignados" value={shown} max={TOTAL}/>
    <div className="arrival-grid">
      {TEAM_IDS.map(team => <TeamArrival key={team} state={state} team={team} picks={picks} latest={latest}/>)}
    </div>
    <div className="arrival-bottom">
      <span role="status">{complete ? <Check size={17}/> : <ChevronsRight size={18}/>} {shown - start} de {end - start} en esta tanda</span>
      <button className="secondary" onClick={onSkip}>{!complete && <FastForward size={15}/>} {complete ? "Ver equipos" : "Saltar animación"}</button>
    </div>
  </dialog>;
}
