import { ScheduleForm } from "./schedule-form";
import { useState } from "react";
import { RosterEntry } from "./roster-entry";
import { CalendarDays, Dice5, FileSpreadsheet, GitMerge, RotateCcw, Shirt, Trophy, UsersRound } from "lucide-react";
import {
  drawPresentation, nextSlot, TEAM_IDS, TOTAL, availableColors, fixtureTeams, COLORS,
  positionLabel, teamName,
} from "../lib/tournament";
import { MATCH_LABELS } from "./scoreboard";

export const STEPS = [
  { id: "roster", label: "Nómina", icon: FileSpreadsheet },
  { id: "players", label: "Jugadores", icon: UsersRound },
  { id: "colors", label: "Camisetas", icon: Shirt },
  { id: "pairings", label: "Cruces", icon: GitMerge },
  { id: "schedule", label: "Horarios", icon: CalendarDays },
  { id: "results", label: "Resultados", icon: Trophy },
];

function PickControl({ state }) {
  const slot = nextSlot(state);
  if (drawPresentation(state.presentation)==="wheel") {
    const remaining = state.roster.filter(player=>player.position===slot.position).length -
      state.picks.filter(player=>player.position===slot.position).length;
    return <div className="control-body"><div className="current">
      <span>Ruleta por posición</span><strong>{positionLabel(slot.position)}</strong>
      <small>{remaining} por sortear</small>
    </div></div>;
  }
  return <div className="control-body"><div className="current">
    <span>Próxima asignación</span><strong>{teamName(state, slot.team)}</strong>
    <small>{positionLabel(slot.position)} · Bombo {slot.pot}</small>
  </div></div>;
}

function ChangeTeams({ state, execute, busy }) {
  const [firstId,setFirstId] = useState("");
  const first = state.picks.find(player => String(player.id) === firstId);
  const partners = first ? state.picks.filter(player => player.team !== first.team &&
    player.position === first.position && player.pot === first.pot) : [];
  function option(player) {
    return <option key={player.id} value={player.id}>{player.name} · {teamName(state,player.team)}</option>;
  }
  return <details className="control-body"><summary>Intercambiar jugadores de equipo</summary>
    <form onSubmit={event=>{
      event.preventDefault();
      const second = partners.find(player => String(player.id) === new FormData(event.currentTarget).get("second"));
      if (second && window.confirm(`¿Intercambiar de equipo a ${first.name} y ${second.name}?`)) {
        execute({type:"swapPlayers",first:first.id,second:second.id});
      }
    }}>
      <label>Jugador<select required value={firstId} onChange={event=>setFirstId(event.target.value)}>
        <option value="">Selecciona un jugador</option>{state.picks.map(option)}
      </select></label>
      <label>Jugador de la misma posición y bombo<select required key={firstId} name="second" defaultValue="" disabled={!first}>
        <option value="">Selecciona el intercambio</option>{partners.map(option)}
      </select></label>
      <button className="secondary" disabled={busy || !first}>Confirmar intercambio</button>
    </form>
  </details>;
}

function ColorControl({ state, execute, busy }) {
  const team = Object.keys(state.colors).length + 1;
  return <div className="control-body">
    <div className="current"><span>Próxima camiseta</span><strong>Equipo {team}</strong></div>
    <button className="primary" disabled={busy} onClick={() => execute({ type: "color" })}><Dice5 size={18} /> Sortear camiseta</button>
    <form onSubmit={(event) => {
      event.preventDefault();
      execute({ type: "color", color: new FormData(event.currentTarget).get("color") });
    }}>
      <label htmlFor="physical-color">Color extraído</label>
      <select name="color" id="physical-color" required defaultValue="">
        <option value="" disabled>Selecciona un color</option>
        {availableColors(state).map((color) => <option value={color.id} key={color.id}>{color.label}</option>)}
      </select>
      <button className="secondary" disabled={busy}>Confirmar color</button>
    </form>
  </div>;
}

function PairingControl({ state, execute, busy }) {
  return <div className="control-body">
    <button className="primary" disabled={busy} onClick={() => execute({ type: "pairings" })}><Dice5 size={18} /> Sortear semifinales</button>
    <form onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      execute({ type: "pairings", teams: form.getAll("team").map(Number) });
    }}>
      {[0, 1].map((index) => <fieldset key={index}>
        <legend>{MATCH_LABELS[index]}</legend>
        <div className="two-fields">{[0, 1].map((side) => <select key={side} aria-label={`${MATCH_LABELS[index]}, equipo ${side + 1}`} name="team" required defaultValue="">
          <option value="" disabled>Equipo {side + 1}</option>
          {TEAM_IDS.map((team) => <option key={team} value={team}>{teamName(state, team)}</option>)}
        </select>)}</div>
      </fieldset>)}
      <button className="secondary" disabled={busy}>Guardar cruces</button>
    </form>
  </div>;
}

function ScheduleControl({ state, execute, busy, demo }) {
  const defaults = ["09:00", "10:00", "11:30", "12:30"];
  return <ScheduleForm initial={demo ? defaults : ["","","",""]} busy={busy} onSave={(times,order)=>{
    const swap = order === "second" || (order === "random" && crypto.getRandomValues(new Uint8Array(1))[0] % 2 === 1);
    execute({type:"schedule",times,swap});
  }}>
    <label htmlFor="order">Primer cruce</label>
    <select id="order" name="order" defaultValue="random">
      <option value="random">Sortear orden</option>
      {state.pairings.map((pair, index) => <option key={index} value={index === 0 ? "first" : "second"}>
        {pair.map((team) => teamName(state, team)).join(" vs. ")}
      </option>)}
    </select>
  </ScheduleForm>;
}

function ScoreControl({ state, execute, busy }) {
  const nextMatch = [0, 1, 2, 3].find((index) => !state.matches[index]);
  const [selected, setSelected] = useState(nextMatch ?? 3);
  const teams = fixtureTeams(state, selected);
  const score = state.matches[selected];
  return <div className="control-body">
    <label htmlFor="result-match">Partido</label>
    <select id="result-match" value={selected} onChange={(event) => setSelected(Number(event.target.value))}>
      {MATCH_LABELS.map((label, index) => <option key={label} value={index} disabled={fixtureTeams(state, index).length !== 2}>{label}</option>)}
    </select>
    <form key={`${selected}:${score?.home}:${score?.away}:${score?.winner}`} onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      execute({ type: "score", index: selected, home: Number(form.get("home")), away: Number(form.get("away")), winner: Number(form.get("winner")) });
    }}>
      <div className="two-fields score-fields">{teams.map((team, index) => <label key={team}>
        <span><Shirt size={18} fill={COLORS.find(c=>c.id===state.colors[team])?.hex} strokeWidth={1.4}/>{teamName(state, team)}</span>
        <input type="number" inputMode="numeric" name={index === 0 ? "home" : "away"} min={0} max={99} step={1} required
          defaultValue={index === 0 ? score?.home : score?.away} />
      </label>)}</div>
      <label htmlFor="winner">Ganador si hay empate</label>
      <select id="winner" name="winner" defaultValue={score?.home === score?.away ? score?.winner ?? "" : ""}>
        <option value="">Selecciona si corresponde</option>
        {teams.map((team) => <option key={team} value={team}>{teamName(state, team)}</option>)}
      </select>
      <button className="primary" disabled={busy || (selected < 2 && (state.matches[2] || state.matches[3]))}>Guardar resultado</button>
    </form>
    {nextMatch === undefined && <button className="secondary finish-tournament" disabled={busy} onClick={() => {
      if(confirm("¿Finalizar el torneo y publicar el podio y los resultados? Revisa los marcadores antes de continuar.")) execute({ type: "finish" });
    }}><Trophy size={18}/>Finalizar torneo</button>}
  </div>;
}

function RosterControl({ state,execute,upload,busy,reviewRoster,cancelReview }) {
  const [method,setMethod]=useState(state.entryRows ? "manual" : "choose");
  if (reviewRoster) return <form onSubmit={event=>{
    event.preventDefault();
    upload(reviewRoster.file,reviewRoster.reviewAll,Object.fromEntries(new FormData(event.currentTarget)));
  }}>
    <strong>Confirmar jugadores</strong>
    <p>Elige una ficha por jugador. Si es otra persona, crea una nueva para mantener separados sus datos.</p>
    {reviewRoster.pending.map(({index,name,position,matches})=>
      <label key={index}>#{index+1} · {name} · {positionLabel(position)}
        <select name={String(index)} required defaultValue="">
          <option value="" disabled>Selecciona una ficha</option>
          {matches.map(p=><option key={p.id} value={p.id}>#{p.id} · {p.username || p.name}</option>)}
          <option value="new">Crear ficha nueva</option>
        </select>
      </label>)}
    <button className="primary" disabled={busy}>Confirmar nómina</button>
    <button className="secondary" type="button" disabled={busy} onClick={cancelReview}>Cancelar</button>
  </form>;
  const rows=state.entryRows ?? state.roster;
  return <div className="control-body">
    <button type="button" className={method==="manual" ? "primary":"secondary"} aria-pressed={method==="manual"} disabled={busy}
      onClick={()=>setMethod("manual")}><UsersRound size={18}/>{state.entryRows ? "Continuar borrador" : "Ingresar jugadores aquí"}</button>
    <button type="button" className={method==="excel" ? "primary":"secondary"} aria-pressed={method==="excel"} disabled={busy}
      onClick={()=>setMethod("excel")}><FileSpreadsheet size={16}/> Importar Excel</button>
    {method==="manual" && <RosterEntry key={JSON.stringify(rows)} rows={rows} execute={execute} busy={busy} upload={upload}/>}
    {method==="excel" && <form onSubmit={(event) => {
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    upload(data.get("file"),data.has("reviewAll"));
  }}>
    <p>Importa los 44 jugadores con nombre, posición y nivel del 1 al 10.</p>
    <label htmlFor="roster-file">Nómina .xlsx</label>
    <input type="file" name="file" id="roster-file" accept=".xlsx" required />
    <p>Se recuperan las cuentas y fotos por nombre completo. Los homónimos se revisan antes de cargar.</p>
    <label className="review-all"><input type="checkbox" name="reviewAll"/> Revisar todas las coincidencias</label>
    <button className="primary" disabled={busy}><FileSpreadsheet size={17} /> Cargar nómina</button>
    <a href="/plantilla-jugadores.xlsx" download>Descargar plantilla vacía</a>
  </form>}
  </div>;
}

export function DrawControls({ reviewRoster, cancelReview, practice, state, stage, demo, busy, execute, upload, reset, closing }) {
  const [replacing,setReplacing]=useState(false);
  const draft=!demo && !practice && state.roster.length>0 && !state.confirmed;
  const canReplace=practice || draft;
  const step = STEPS.find((step) => step.id === stage);
  const Icon = step.icon;
  return <aside className="control-panel" aria-labelledby="control-title">
    <div className="panel-header"><span><Icon size={19} /></span><div><small>{state.isAdmin ? "Administrador" : "Panel del organizador"}</small><h2 id="control-title">{step.label}</h2></div></div>
    {state.roster.length>0 && canReplace && <details className="control-body" open={replacing} onToggle={e=>setReplacing(e.currentTarget.open)}>
      <summary>Editar o reemplazar nómina del {practice?"ensayo":"borrador"}</summary>
      {replacing && <RosterControl state={state} execute={execute} reviewRoster={reviewRoster} cancelReview={cancelReview} busy={busy} upload={upload}/>}
    </details>}
    {draft ? <div className="control-body"><strong>Nómina oficial en borrador</strong>
      <details><summary>Revisar los {state.roster.length} jugadores</summary><ol>{state.roster.map(p=><li key={p.id}>{p.name} · {positionLabel(p.position)} · Nivel {p.level}{p.age && ` · ${p.age} años`}</li>)}</ol></details>
      <button className="primary" disabled={busy} onClick={()=>{if(confirm("¿Confirmar estos jugadores, posiciones y niveles para el sorteo oficial?"))execute({type:"confirm"})}}>Confirmar nómina oficial</button>
    </div> : state.done ? <p>El torneo está cerrado.{!demo && !practice && !state.isAdmin && " Solo el administrador puede reabrirlo."}</p> : <>
      {stage === "roster" && <RosterControl state={state} execute={execute} reviewRoster={reviewRoster} cancelReview={cancelReview} busy={busy} upload={upload} />}
      {stage === "players" && <PickControl state={state} />}
      {stage === "colors" && !closing && <ColorControl key={Object.keys(state.colors).length} state={state} execute={execute} busy={busy} />}
      {stage === "pairings" && <PairingControl state={state} execute={execute} busy={busy} />}
      {stage === "schedule" && <ScheduleControl state={state} execute={execute} busy={busy} demo={demo} />}
      {stage === "results" && <ScoreControl key={state.matches.filter(Boolean).length} state={state} execute={execute} busy={busy} />}
    </>}
    {!demo && !state.done && state.picks.length===TOTAL && <ChangeTeams state={state} execute={execute} busy={busy}/>}
    <div className="panel-footer">
      {(demo || practice || state.isAdmin) && <button className="text-button" disabled={busy || (!demo && !state.picks.length) || !(typeof state.history === "number" ? state.history : state.history.length)} onClick={() => {
        if (demo || practice || confirm("¿Deshacer la última acción del sorteo oficial?")) execute({type:"undo"});
      }}><RotateCcw size={15} /> Deshacer última acción</button>}
      {practice && <button className="text-button" disabled={busy} onClick={()=>{if(confirm("¿Iniciar un ensayo nuevo con una copia de los jugadores oficiales? Se reemplazará el ensayo actual.")) execute({type:"copyOfficial"})}}>Ensayar con una copia del oficial</button>}
      {practice && state.roster.length>0 && <button className="text-button" disabled={busy || !state.picks.length} onClick={()=>{if(confirm("¿Reiniciar solo el ensayo? Se conservarán los usuarios y las fotos.")) execute({type:"reset"})}}>Reiniciar ensayo</button>}
      {practice && !!state.roster.length && <button className="text-button" disabled={busy} onClick={()=>{if(confirm("¿Borrar la nómina y los resultados del ensayo?")) execute({type:"delete"})}}>Borrar ensayo</button>}
      {!practice && !demo && state.isAdmin && <a href="/administrador">Administración del oficial →</a>}
      {demo && <button className="text-button" disabled={busy} onClick={reset}>Reiniciar demo</button>}
    </div>
  </aside>;
}
