import { Clock3, Goal, Shirt, Trophy, UsersRound } from "lucide-react";
import { COLORS, POSITIONS, TEAM_IDS, fixtureTeams, teamName } from "../lib/tournament";

const ROW_LABELS = ["ARCO", "DEFENSA", "MEDIO", "ATAQUE"];

export function TeamsBoard({ state }) {
  return <div className="team-grid">
    {TEAM_IDS.map((team) => {
      const picks = state.picks.filter((pick) => pick.team === team);
      const color = COLORS.find((color) => color.id === state.colors[team]);
      return <article key={team} className="team-card" style={{ "--team-color": color?.hex ?? "#a6bac3" }}>
        <header className="team-head">
          <div className="kit"><Shirt size={23} aria-hidden /></div>
          <div><h3>{teamName(state, team)}</h3><p>{color ? "Camiseta asignada" : "Camiseta por sortear"}</p></div>
          <span className="team-count">{picks.length}<span> / 11</span></span>
        </header>
        <div className="pitch" aria-label="Alineación 4-4-2">
          <div className="pitch-lines" aria-hidden><i /><b /><em /></div>
          {POSITIONS.map(({ id, count }, row) => <div className="formation" key={id}>
            <span className="position-label">{ROW_LABELS[row]}</span>
            <div className="positions">
              {Array.from({ length: count }, (_, index) => {
                const player = picks.find((pick) => pick.position === id && pick.pot === index + 1);
                return <div className={`player ${player ? "has-player" : ""}`} key={index} title={player?.name}
                  aria-label={player?.name ?? `${ROW_LABELS[row]} ${index + 1}, vacante`}>
                  <span className="player-dot">{player ? player.name.split(" ").slice(0, 2).map((name) => name[0]).join("") : "–"}</span>
                  <span className="player-name">{player?.name}</span>
                </div>;
              })}
            </div>
          </div>)}
        </div>
      </article>;
    })}
  </div>;
}

export const MATCH_LABELS = ["Semifinal 1", "Semifinal 2", "Tercer lugar", "Final"];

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
    <span>Fútbol Arica<small>CUADRANGULAR</small></span>
  </div>;
}

export function BoardHeading({ total, assigned }) {
  return <div className="board-heading">
    <h2><UsersRound size={20} aria-hidden /> Equipos</h2>
    <span>{assigned} de {total} asignados</span>
  </div>;
}
