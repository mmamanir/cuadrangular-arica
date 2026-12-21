import { useEffect, useRef, useState } from "react";
import { Clock3, Goal, Shirt, Trophy, UsersRound, X } from "lucide-react";
import { COLORS, POSITIONS, TEAM_IDS, fixtureTeams, teamName } from "../lib/tournament";
import { cardFor, cardLines } from "../lib/player-card";
import { PlayerCard, Portrait } from "./player-card";
import { TeamAnalysis } from "./team-analysis";
import { eventTitle } from "../lib/event";

const ROW_LABELS = ["ARCO", "DEFENSA", "MEDIO", "ATAQUE"];

export function TeamPitch({ picks, highlight, onView }) {
  return <div className="pitch" role="group" aria-label="Alineación 4-4-2">
    <div className="pitch-lines" aria-hidden><i /><b /></div>
    {POSITIONS.map(({ id, count }, row) => <div className="formation" key={id}>
      <span className="position-label">{ROW_LABELS[row]}</span>
      <div className="positions">
        {Array.from({ length: count }, (_, index) => {
          const player = picks.find((pick) => pick.position === id && pick.pot === index + 1);
          const arriving = player && highlight?.id === player.id;
          const portrait = player && <Portrait player={player} index={cardFor(player).portrait} />;
          return <div className={`player${player ? " has-player" : ""}${arriving ? " player-revealed" : ""}`}
            key={player ? `${player.id}:${player.cardSeed ?? ""}` : `empty-${index}`} title={player?.name}>
            {player && onView ? <button type="button" className="player-dot avatar-button" onClick={() => onView(player.id)}
              aria-label={`Ver carta de ${player.name}`}>{portrait}</button>
              : <span className={`player-dot${player ? " avatar-button" : ""}`} aria-hidden="true">{portrait || "–"}</span>}
            <span className="player-name">{player && cardLines(player).map((line,i)=>line && <span key={i}>{line}</span>)}</span>
          </div>;
        })}
      </div>
    </div>)}
  </div>;
}


export function TeamsBoard({ state, reveal, initialStats, practice, demo }) {
  const [viewing, setViewing] = useState(null);
  const dialog = useRef(null);
  const selected = state.picks.find((pick) => pick.id === viewing);
  useEffect(() => {
    if (selected && !dialog.current.open) dialog.current.showModal();
    if (!selected && dialog.current.open) dialog.current.close();
  }, [selected]);
  return <>
    <dialog className="card-dialog" ref={dialog} aria-label="Carta de jugador"
      onClose={() => setViewing(null)} onClick={(event) => { if (event.target === dialog.current) dialog.current.close(); }}>
      {selected && <div className="card-view">
        <button aria-label="Cerrar carta" type="button" onClick={() => dialog.current.close()}><X size={18} /></button>
        <PlayerCard player={selected} team={teamName(state, selected.team)} />
      </div>}
    </dialog>
    <TeamAnalysis state={state} view={setViewing} initialStats={initialStats} practice={practice} demo={demo}>
    {(open,teams)=><div className="team-grid">
    {(teams?.map(t=>t.id) ?? TEAM_IDS).map((team) => {
      const picks = state.picks.filter((pick) => pick.team === team);
      const color = COLORS.find((color) => color.id === state.colors[team]);
      const newKit = reveal?.type === "kit" && reveal.team === team;
      return <article key={team} className="team-card" style={{ "--team-color": color?.hex ?? "#a6bac3" }}>
        <header className="team-head">
          <div className={`kit${newKit ? " kit-revealed" : color ? " assigned" : ""}`} key={newKit ? reveal.key : "kit"}><Shirt size={23} aria-hidden /></div>
          <div><h3>{teamName(state, team)}</h3><p>{color ? "Camiseta asignada" : "Camiseta por sortear"}</p></div>
          <span className="team-count">{picks.length}<span> / 11</span></span>
        </header>
        <TeamPitch picks={picks} highlight={reveal?.player} onView={setViewing} />
        {open && <button className="ta-open" onClick={()=>open(team)}>
          Ver estadísticas <b>{teams.find(t=>t.id===team).rating?.toLocaleString("es-CL") ?? "—"} GRL</b>
        </button>}
        {!open && teams && <div className="ta-roster">{picks.map(p=><div key={p.id}>
          <button onClick={()=>setViewing(p.id)}>{p.name}</button>
          {p.level!=null && <small>Nivel {p.level}</small>}
          <b>{cardFor(p).average}</b></div>)}</div>}
      </article>;
    })}
    </div>}
    </TeamAnalysis>
  </>;
}

import { MATCH_LABELS } from "../lib/organizer-summary";
export { MATCH_LABELS };

export function MatchBoard({ state }) {
  return <section className="calendar" aria-labelledby="calendar-title">
    <h2 id="calendar-title"><Clock3 size={19} aria-hidden /> Cronograma</h2>
    <div className="match-grid">
      {MATCH_LABELS.map((label, index) => {
        const teams = fixtureTeams(state, index);
        const score = state.matches[index];
        const placeholder = ["Cruce por sortear", "Cruce por sortear", "Perdedores de semifinales", "Ganadores de semifinales"][index];
        return <article key={label} className="match">
          <div><strong>{label}</strong><time>{state.times[index] || "Pendiente"}</time></div>
          <p>{teams.length ? teams.map((team) => teamName(state, team)).join(" vs. ") : placeholder}</p>
          {score && <p className="match-score">{score.home}–{score.away}{score.home === score.away ? ` · Gana ${teamName(state, score.winner)}` : ""}</p>}
        </article>;
      })}
    </div>
    {state.matches[3] && <p className="champion"><Trophy size={19} aria-hidden /> Campeón: {teamName(state, state.matches[3].winner)}</p>}
  </section>;
}

export function Brand() {
  return <div className="brand"><span className="brand-mark"><Goal size={23} aria-hidden /></span>
    <span>{eventTitle}</span>
  </div>;
}

export function BoardHeading({ total, assigned }) {
  return <div className="board-heading">
    <h2><UsersRound size={20} aria-hidden /> Equipos</h2>
    <span>{assigned} de {total} asignados</span>
  </div>;
}
