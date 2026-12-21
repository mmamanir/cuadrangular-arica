import { useState } from "react";
import { POSITIONS, TEAM_IDS, TOTAL, positionLabel } from "../lib/tournament";
import "./roster-entry.css";

export function RosterEntry({rows,busy,execute,upload}) {
  const [editing,setEditing]=useState(null);
  const [review,setReview]=useState(false);
  const counts=Object.fromEntries(POSITIONS.map(({id})=>[id,rows.filter(row=>row.position===id).length]));
  const player=rows[editing];
  const hasRoom=({id,count})=>id===player?.position || counts[id]<count*TEAM_IDS.length;
  const available=POSITIONS.filter(hasRoom);
  function save(event) {
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const updated={name:form.get("name").trim(),position:form.get("position"),level:Number(form.get("level"))};
    if (form.get("age")) updated.age=Number(form.get("age"));
    const next=editing===null ? [...rows,updated] : rows.map((row,index)=>index===editing ? updated : row);
    execute({type:"saveRosterDraft",rows:next});
  }
  return <section className="roster-entry">
    <h3>Ingresar jugadores</h3>
    <p>Cada jugador que guardes queda en el borrador de este torneo. Puedes cerrar la página y continuar desde otro dispositivo con tu cuenta.</p>
    <strong>{rows.length} de {TOTAL} jugadores</strong>
    <ul className="position-counts">{POSITIONS.map(({id,label,count})=>
      <li key={id}>
        <span>{label}</span>
        <b>{counts[id]} / {count*TEAM_IDS.length}</b>
        <progress aria-label={label} value={counts[id]} max={count*TEAM_IDS.length}/>
      </li>)}</ul>
    {(editing!==null || rows.length<TOTAL) && <form key={editing ?? "new"} onSubmit={save}>
      <label>Nombre completo<input name="name" required maxLength={80} autoComplete="off" defaultValue={player?.name ?? ""}/></label>
      <label>Posición<select name="position" defaultValue={player?.position ?? available[0]?.id}>
        {available.map(({id,label})=><option key={id} value={id}>{label}</option>)}
      </select></label>
      <label>Edad (opcional)<input name="age" type="number" inputMode="numeric" min="1" max="120" defaultValue={player?.age ?? ""}/></label>
      <label>Nivel de juego<select name="level" required defaultValue={player?.level ?? ""}>
        <option value="" disabled>Elige del 1 al 10</option>
        {Array.from({length:10},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}
      </select></label>
      <button className="primary" disabled={busy}>{editing===null ? "Guardar jugador" : "Guardar corrección"}</button>
      {editing!==null && <button type="button" className="secondary" onClick={()=>setEditing(null)}>Cancelar edición</button>}
    </form>}
    {!!rows.length && <details open={editing!==null || undefined}><summary>Ver y editar jugadores ({rows.length})</summary>
      <ol>{rows.map((row,index)=><li key={index}>
        <strong>{row.name}</strong><small>{positionLabel(row.position)} · Nivel {row.level}{row.age && ` · ${row.age} años`}</small>
        <button className="secondary" disabled={busy} onClick={event=>{
          setEditing(index);
          const section=event.currentTarget.closest("section");
          requestAnimationFrame(()=>section.querySelector('input[name="name"]')?.focus());
        }}>Editar</button>
        <button className="secondary" disabled={busy} onClick={()=>{
          if (confirm("¿Quitar a "+row.name+" del borrador?")) execute({type:"saveRosterDraft",rows:rows.filter((_,i)=>i!==index)});
        }}>Quitar</button>
      </li>)}</ol>
    </details>}
    {rows.length===TOTAL && <>
      <label className="review-all"><input type="checkbox" checked={review} onChange={event=>setReview(event.target.checked)}/> Revisar todas las coincidencias de fichas</label>
      <button className="primary" disabled={busy || editing!==null} onClick={()=>upload(null,review)}>Cargar estos 44 jugadores</button>
    </>}
  </section>;
}
