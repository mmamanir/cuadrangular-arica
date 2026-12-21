import { useEffect, useRef, useState } from "react";
import { TeamPitch } from "./scoreboard";
import { PackageOpen, Shirt, Swords, Trophy } from "lucide-react";
import { COLORS, SLOTS, nextSlot, drawPresentation, positionLabel, teamName } from "../lib/tournament";
import { PlayerCard, SealedPack } from "./player-card";
import { WheelStage } from "./wheel-draw";
import "./pack.css";

export function getReveal(previous, next) {
  const latest = next.picks.at(-1);
  const prior = previous.picks.at(-1);
  if (latest && next.picks.length >= previous.picks.length &&
      (latest.id !== prior?.id || latest.cardSeed !== prior?.cardSeed)) {
    return { type: "player", player: latest };
  }
  if (Object.keys(next.colors).length > Object.keys(previous.colors).length) {
    const team = Object.keys(next.colors).length;
    return { type: "kit", team, color: next.colors[team] };
  }
  if (next.pairings.length > previous.pairings.length) return { type: "pairings" };
  if (next.matches[3] && !previous.matches[3]) return { type: "winner", team: next.matches[3].winner };
  return null;
}

// Give the card time to open and be read before moving to the pitch.
export const CARD_READ_MS = 2100;

function PackStage({ state, event, drawing, busy, openPack, live, onDisplay }) {
  const player = drawing ? null : state.picks.at(-1);
  const slot = nextSlot(state);
  const ready = Boolean(state.roster?.length || state.rosterCount);
  const eventKey = event?.type === "player" ? event.key : null;
  const stageElement = useRef(null);
  const [view, setView] = useState(null);
  const choice = view?.key === eventKey ? view?.scene : null;
  const onPitch = Boolean(player && (choice === "pitch" || (!choice && eventKey === null)));
  const emerging = Boolean(player && eventKey !== null && !choice);
  const [loadedKey,setLoadedKey]=useState(null);
  const cardReady=eventKey===loadedKey;
  const teammates = player ? state.picks.filter((pick) => pick.team === player.team) : [];

  useEffect(() => {
    if (eventKey === null || drawing) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!live && window.matchMedia("(max-width: 760px)").matches) {
      const rect = stageElement.current.getBoundingClientRect();
      if (rect.top < -24 || rect.top > window.innerHeight / 2) {
        stageElement.current.scrollIntoView({ block: "start", behavior: reduced ? "instant" : "smooth" });
      }
    }
    if (!cardReady) return;
    onDisplay?.(CARD_READ_MS+1300);
    const timer = window.setTimeout(() => {
      // Keep a manually selected scene, including when the user revisits the card.
      setView((current) => current?.key === eventKey ? current : { key: eventKey, scene: "pitch" });
    }, reduced ? 900 : CARD_READ_MS);
    return () => window.clearTimeout(timer);
  }, [eventKey, drawing, live, cardReady, onDisplay]);

  const caption = drawing ? "Abriendo sobre" : player ? "Última incorporación" : "Sobre de jugador";
  const title = player ? player.name : ready && slot ? positionLabel(slot.position) : "Esperando la nómina";
  const detail = player ? teamName(state, player.team) : ready && slot ? `Bombo ${slot.pot} · ${teamName(state, slot.team)}` : "";
  return <section ref={stageElement} className={`reveal pack-stage${onPitch ? " lineup-scene" : ""}`}
    aria-label="Presentación del sorteo">
    <div className="scene-topline"><span><span className="draw-indicator" /> Sorteo de jugadores</span>
      <span>{state.picks.length} / {SLOTS.length}</span></div>
    {onPitch ? <div className="featured-lineup" key={`pitch:${player.id}:${player.cardSeed}`}>
      <header><div><small>Alineación · 4-4-2</small><h3>{detail}</h3></div>
        <span>{teammates.length} / 11</span></header>
      <TeamPitch picks={teammates} highlight={player} />
      <div className="arrival-summary" role="status"><span aria-hidden="true">↗</span>
        <p><strong>{player.name}</strong><small>Se incorpora como {positionLabel(player.position).toLowerCase()}</small></p>
      </div>
    </div> : <>
      <div className="pack-copy" aria-live="polite" role="status" aria-atomic="true">
        <small>{caption}</small><h3>{title}</h3>{detail && <p>{detail}</p>}
      </div>
      <div className={`pack-display${drawing ? " is-opening" : emerging && cardReady ? " is-emerging" : ""}`}
        key={drawing ? "opening" : eventKey ?? "rest"}>
        <div className="pack-light" aria-hidden="true" />
        {emerging && cardReady && <div className="foil-shell" aria-hidden="true">
          <div className="foil-half"><SealedPack title={state.event?.title}/></div>
          <div className="foil-half"><SealedPack title={state.event?.title}/></div>
        </div>}
        {emerging && cardReady && <div className="pack-sparks" aria-hidden="true">{Array.from({ length: 12 }, (_, i) =>
          <i key={i} style={{ "--angle": `${i * 30}deg` }} />)}</div>}
        {player ? <PlayerCard onReady={()=>setLoadedKey(eventKey)} player={player} team={teamName(state, player.team)} /> : <SealedPack title={state.event?.title}/>}
      </div>
    </>}
    {(openPack || player) && <div className="scene-actions">
      {player && <button type="button" className="secondary" disabled={emerging && !cardReady} onClick={() => setView({
        key: eventKey, scene: onPitch ? "card" : "pitch",
      })}>{onPitch ? "Ver carta" : "Ver cancha"}</button>}
      {openPack && <button className="primary pack-open" type="button" disabled={busy || emerging} onClick={openPack}>
        <PackageOpen size={17} aria-hidden /> {drawing ? "Abriendo…" : state.picks.length ? "Siguiente sobre" : "Abrir sobre"}
      </button>}
    </div>}
  </section>;
}

export function DrawReveal({ state, event, drawing, busy, openPack, live, onWheelFinish, onDisplay }) {
  if (!event || event.type === "player" || drawing || openPack) {
    if (drawPresentation(state.presentation)==="wheel") return <WheelStage state={state} event={event} busy={busy} draw={openPack} onFinish={onWheelFinish} onDisplay={onDisplay}/>;
    return <PackStage state={state} event={event} drawing={drawing} busy={busy} openPack={openPack} live={live} onDisplay={onDisplay} />;
  }
  const kit = event?.type === "kit" ? COLORS.find(({ id }) => id === event.color) : null;
  let caption = "Camiseta asignada";
  let title = kit ? `Equipo ${event.team} · ${kit.label}` : "";
  let detail = "";
  let Icon = Shirt;

  if (event.type === "pairings") {
    caption = "Cruces confirmados";
    title = "Semifinales listas";
    detail = state.pairings.map((pair) => pair.map((team) => teamName(state, team)).join(" vs. ")).join("  /  ");
    Icon = Swords;
  } else if (event?.type === "winner") {
    caption = "Campeón del torneo";
    title = teamName(state, event.team);
    detail = "";
    Icon = Trophy;
  }

  return <div className="reveal" role="status" aria-live="polite" aria-atomic="true"
    style={kit ? { "--reveal-accent": kit.hex } : undefined}>
    <div className="reveal-frame revealing" key={event.key}>
      <span className="reveal-icon" aria-hidden>{event.type==="winner" ? <img src="/copa-arica.webp" width="25" alt=""/> : <Icon size={26} strokeWidth={1.6} />}</span>
      <div className="reveal-copy">
        <span>{caption}</span><strong>{title}</strong>
        {detail && <small>{detail}</small>}
      </div>
      <svg className="reveal-stripes" aria-hidden viewBox="0 0 110 100" fill="none">
        <path d="M15 100 70 0M38 100 93 0M61 100 116 0" stroke="currentColor" strokeWidth="13" />
      </svg>
    </div>
  </div>;
}
