import { ScheduleForm } from "./schedule-form";
import { RefreshCw, RotateCcw, ShieldCheck, Trash2, Undo2 } from "lucide-react";
import { positionLabel, stageOf, teamName, TOTAL } from "../lib/tournament";
import { MatchBoard, TeamsBoard } from "./scoreboard";
import { STEPS } from "./draw-controls";
import "./admin.css";

function phase(draw) {
  if (!draw.roster.length) return "Sin nómina";
  if (!draw.confirmed) return "Borrador";
  if (draw.done) return "Torneo cerrado";
  if (!draw.picks.length) return "Nómina confirmada";
  return STEPS.find(step => step.id === stageOf(draw)).label;
}

function OfficialActions({state,busy,execute}) {
  const actions = [
    {
      type:"undo", title:state.done ? "Reabrir torneo" : "Deshacer última acción", Icon:Undo2,
      disabled:!state.picks.length || !state.history,
      question:state.done ? "¿Reabrir el torneo oficial para editarlo? Se conservarán los resultados." : "¿Deshacer la última acción del oficial? En una tanda se retira solo el último jugador asignado."
    },
    {
      type:"reset", title:"Reiniciar oficial", Icon:RotateCcw,
      disabled:!state.picks.length,
      question:"¿Reiniciar el sorteo oficial? Se conservarán los jugadores y sus fichas. Se borrarán las asignaciones, camisetas, cruces, horarios y resultados."
    },
    {
      type:"delete", title:"Eliminar sorteo oficial", Icon:Trash2,
      disabled:!state.roster.length,
      question:"¿Eliminar el sorteo oficial completo? Se retirará la nómina y se borrarán los resultados. El organizador podrá cargar otro Excel. Las fichas y fotos quedarán guardadas."
    }
  ];
  return <section className="admin-box admin-actions">
    <h2>Recuperación del oficial</h2>
    <p>Reiniciar vuelve al primer jugador con la misma nómina. Eliminar permite cargar una nueva.</p>
    <div>{actions.map(({type,title,Icon,disabled,question}) =>
      <button key={type} disabled={busy || disabled} className="secondary" onClick={()=>{
        if (type==="delete" && state.done) {
          const title=window.prompt("Se eliminará el torneo cerrado. Para confirmar escribe "+state.event.title);
          if (title===state.event.title) execute({type,title});
        } else if (window.confirm(question)) execute({type});
      }}><Icon size={16}/>{title}</button>
    )}</div>
  </section>;
}

function PairControl({state,busy,execute,demo=false,practice=false}) {
  const type=demo ? "configureDemoPair" : practice ? "configurePracticePair" : "configurePair";
  const {active,suggested,references}=state.pairSettings;
  const legacy=active?.length===2;
  const selected=legacy ? [...active,...suggested.slice(2)] : suggested;
  const playerName=id=>state.roster.find(player=>player.id===id)?.name;
  const missing=references.filter((_,index)=>!suggested[index]);
  return <section className="admin-box">
    <h3>{demo ? "Turbo de la demo" : practice ? "Turbo del ensayo" : "Turbo del sorteo oficial"}</h3>
    {demo && <p>Para probar desde el primer sobre o giro, <a href="/demo">abre la demo</a> y pulsa Reiniciar demo.</p>}
    {active ? <>
      <p>Mismo equipo · {active.slice(0,3).map(playerName).join(", ")}</p>
      {legacy ? <p>Está activa la pareja anterior. Completa las dos fichas nuevas para actualizarla.</p> : <p>Otro equipo · {playerName(active[3])}</p>}
      <button className="secondary" disabled={busy} onClick={()=>execute({type,players:null})}>Desactivar turbo</button>
    </> : null}
    {(!active || legacy) && <form className="control-body" key={JSON.stringify([state.photoScope,selected])} onSubmit={event=>{
      event.preventDefault();
      execute({type,players:new FormData(event.currentTarget).getAll("player").map(Number)});
    }}>
      {!!missing.length && <p>Revisa la selección. Falta una coincidencia única para {missing.join(" y ")}.</p>}
      {!demo && !state.started && !state.picks?.length && <p>Si los dos primeros están en el mismo bombo, se intercambiará uno con el jugador de nivel más cercano de un bombo contiguo de su posición. Los niveles se mantienen.</p>}
      {references.map((name,index)=><label key={name}>{index===3?"Otro equipo":index===2?"Arquero del grupo":"Mismo equipo"} · {name}
        <select required name="player" defaultValue={selected[index] ?? ""}>
          <option value="">Selecciona un jugador</option>
          {state.roster.filter(p=>index!==2 || p.position==="arquero").map(player=><option key={player.id} value={player.id}>{player.name} · {positionLabel(player.position)} · Bombo {player.pot} · #{player.id}</option>)}
        </select>
      </label>)}
      <button className="primary" disabled={busy}>{legacy?"Actualizar turbo":"Activar turbo"}</button>
    </form>}
  </section>;
}

export function AdminPanel({state,busy,execute,refresh,children}) {
  const rehearsal = state.practiceSummary;
  const picks = new Map(state.picks.map(p => [p.id,p]));
  return <div className="admin-panel">
    <header>
      <h2><ShieldCheck size={22}/> Panel de administrador</h2>
      <button className="secondary" disabled={busy} onClick={refresh}><RefreshCw size={16}/> Actualizar</button>
    </header>
    <div className="admin-draws">
      <section className="admin-box">
        <h3>Sorteo oficial</h3>
        <strong>{phase(state)}</strong>
        <p>{state.roster.length} inscritos · {state.picks.length} de {TOTAL} asignados</p>
        <progress max={TOTAL} value={state.picks.length} aria-label="Jugadores asignados en el oficial"/>
        <a className="primary" href="/organizador">Abrir y editar oficial</a>
      </section>
      <section className="admin-box">
        <h3>Ensayo</h3>
        <strong>{rehearsal.done ? "Cerrado" : rehearsal.assigned ? "En curso" : rehearsal.players ? "Listo para sortear" : "Sin nómina"}</strong>
        <p>{rehearsal.players} inscritos · {rehearsal.assigned} de {TOTAL} asignados</p>
        <progress max={TOTAL} value={rehearsal.assigned} aria-label="Jugadores asignados en el ensayo"/>
        <a className="secondary" href="/ensayo">Abrir y editar ensayo</a>
      </section>
    </div>
    <OfficialActions state={state} busy={busy} execute={execute}/>
    {state.practiceSettings && <PairControl practice state={state.practiceSettings} busy={busy} execute={execute}/>}
    {state.demoSettings && <PairControl demo state={state.demoSettings} busy={busy} execute={execute}/>}
    {!!state.roster.length && <>
      {!state.done && <PairControl state={state} busy={busy} execute={execute}/>}
      <details className="admin-box">
        <summary>Nómina oficial ({state.roster.length})</summary>
        <div className="admin-table"><table>
          <thead><tr>{["Jugador","Posición","Nivel","Bombo","Equipo"].map(label=><th key={label}>{label}</th>)}</tr></thead>
          <tbody>{state.roster.map(p=><tr key={p.id}>
            <td>{p.name}</td><td>{positionLabel(p.position)}</td><td>{p.level}</td><td>{p.pot}</td>
            <td>{picks.has(p.id) ? teamName(state,picks.get(p.id).team) : "Pendiente"}</td>
          </tr>)}</tbody>
        </table></div>
      </details>
      {children}
    </>}
    {!!state.pairings.length && <div>
      <MatchBoard state={state}/>
      {!!state.times.length && !state.done && <ScheduleForm key={state.times.join()} editing initial={state.times} busy={busy} onSave={times=>execute({type:"reschedule",times})}/>}
    </div>}
    {!!state.picks.length && <TeamsBoard state={state}/>}
  </div>;
}
