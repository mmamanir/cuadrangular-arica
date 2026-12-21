import {useEffect,useState} from "react";
import {IdCard,MessageCircle,Shirt,ArrowDown,ChevronRight} from "lucide-react";
import {eventPath,standings} from "../lib/events";
import {teamName,COLORS,fixtureTeams} from "../lib/tournament";

import {cardFor} from "../lib/player-card";
import {DownloadImage} from "./event-images";
import {PlayerCard} from "./player-card";
import "./event-hub.css";

function WhatsApp({event,label="Compartir por WhatsApp",player}) {
  return <button className="secondary" onClick={()=>{
    const link=new URL(eventPath(event),location.origin);
    if(player) link.searchParams.set("jugador",player.id);
    const title=player ? "Tarjeta de "+player.name+" · "+event.title : event.title;
    window.open("https://wa.me/?text="+encodeURIComponent("⚽ "+title+"\n"+link.href),"_blank","noopener,noreferrer");
  }}><MessageCircle size={17}/>{label}</button>;
}

async function resizeCover(file) {
  const img=await createImageBitmap(file);
  const canvas=document.createElement("canvas");
  canvas.width=760;
  canvas.height=250;
  const scale=Math.max(canvas.width/img.width,canvas.height/img.height);
  canvas.getContext("2d").drawImage(img,(760-img.width*scale)/2,(250-img.height*scale)/2,img.width*scale,img.height*scale);
  img.close();
  return canvas.toDataURL("image/jpeg",.66);
}

function Privacy({event,execute,busy}) {
  const [list,setList]=useState(null);
  return <div>
    <button className="secondary" disabled={busy} onClick={async()=>{
      if(list) return setList(null);
      try {
        const res=await fetch("/api/tournament?event="+encodeURIComponent(event.id),{cache:"no-store"});
        const data=await res.json();
        setList(data.state.picks.filter(p=>p.photo));
      } catch {alert("No se pudo cargar la lista de fotografías.");}
    }}>{list?"Cerrar fotografías":"Retirar fotografía"}</button>
    {list && <div className="photo-list">
      {!list.length && <p>No hay fotografías.</p>}
      {list.map(p=><div className="photo-row" key={p.id}>
        <img width="48" src={p.photo} alt=""/>{p.name}
        <button disabled={busy} className="secondary" onClick={()=>{
          if(!confirm("¿Eliminar la fotografía de "+p.name+" en este torneo?")) return;
          setList(null);
          execute({type:"removeEventPhoto",id:event.id,player:p.id,version:new URL(p.photo,location.href).searchParams.get("image")});
        }}>Retirar</button>
      </div>)}
    </div>}
  </div>;
}

export function EventHub({state,execute,busy,admin}) {
  const [error,setError]=useState("");
  const event=state.event;
  if (!event) return null;
  const initial=state.done?{}:event;
  return <section className="event-hub">
    <details key={event.id+state.done}>
      <summary>{state.done?"＋ Crear siguiente torneo":"Datos del torneo (opcional)"}</summary>
      <form onSubmit={async e=>{
        e.preventDefault();
        setError("");
        const {title,date,place,description,photo,remove}=Object.fromEntries(new FormData(e.currentTarget));
        try {
          const cover=photo.size?await resizeCover(photo):remove?"":initial.cover;
          if (cover?.length>95000) throw Error();
          if (state.done && !confirm("¿Guardar este torneo en el historial y empezar otro con una nómina nueva? El enlace anterior seguirá disponible.")) return;
          execute({type:state.done?"newEvent":"editEvent",title,date,place,description,cover});
        } catch {setError("Prueba con otra portada o deja la imagen en blanco.")}
      }}>
        <label>Nombre del torneo<input required maxLength={72} defaultValue={initial.title} name="title"/></label>
        <label>Fecha<input type="date" defaultValue={initial.date} name="date"/></label>
        <label>Lugar<input maxLength={95} defaultValue={initial.place} name="place"/></label>
        <label>Descripción<input maxLength={240} defaultValue={initial.description} name="description"/></label>
        <label>Portada opcional<input name="photo" type="file" accept="image/*"/></label>
        {initial.cover && <label><input type="checkbox" name="remove"/> Quitar portada</label>}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{state.done?"Crear torneo":"Guardar datos"}</button>
      </form>
    </details>
    <details>
      <summary>Historial de torneos ({state.archives.length+Number(state.done)})</summary>
      {!state.done && !state.archives.length && <p>Aquí aparecerán los torneos terminados.</p>}
      {[...(state.done?[{...event,champion:teamName(state,state.matches[3].winner)}]:[]),...state.archives].map(item=>
        <div key={item.id} className="past-event">
          <div><strong>{item.title}</strong><p>{item.date} · Campeón · {item.champion}</p></div>
          <a className="primary" href={eventPath(item)} target="_blank" rel="noreferrer">Ver resultados</a>
          <WhatsApp event={item}/>
          {admin && <Privacy event={item} execute={execute} busy={busy}/>}
          {admin && item.id!==event.id && <button className="secondary" disabled={busy} onClick={()=>{
            const title=prompt("Para eliminar este histórico y su enlace, escribe el nombre exacto del torneo: "+item.title);
            if(title===item.title) execute({type:"deleteArchive",id:item.id,title});
            else if(title!==null) alert("Nombre incorrecto. El torneo se conserva.");
          }}>Eliminar histórico</button>}
        </div>)}
    </details>
  </section>;
}

export function TournamentFinal({state,practice,demo}) {
  const rows=standings(state);
  const [search,setSearch]=useState("");
  const [selected,select]=useState(null);
  useEffect(()=>{
    const id=Number(new URLSearchParams(location.search).get("jugador"));
    if (id && state.picks.some(p=>p.id===id)) {
      select(id);
      document.getElementById("my-card")?.scrollIntoView();
    }
  },[state.event?.id]);
  if(!rows.length) return null;
  const winner=rows[0].team;
  const name=id=>teamName(state,id);
  const tone=id=>COLORS.find(c=>c.id===state.colors[id])?.hex;
  const leaders=(key,fn)=>rows.filter(r=>r[key]===fn(...rows.map(v=>v[key]))).map(r=>name(r.team)).join(", ");
  const total=rows.reduce((n,r)=>n+r.goals,0);
  const rating=id=>state.picks.filter(p=>p.team===id).reduce((n,p)=>n+cardFor(p).average,0)/11;
  const favorite=Math.max(...rows.map(r=>rating(r.team)));
  const normalize=s=>s.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu,"");
  const matches=state.picks.filter(p=>normalize(p.name+" "+(p.cardName||"")).includes(normalize(search)));
  const player=matches.find(p=>p.id===selected)??matches[0];
  const final=state.matches[3];
  const [a,b]=fixtureTeams(state,3);
  return <section className="trophy-room">
    <div className="champion-stage" style={{"--champ":tone(winner)}}>
      <div aria-hidden="true" className="gold-rain">{Array.from({length:54},(_,i)=><i key={i} style={{left:(i*37%100)+"%",animationDelay:i%13*.16+"s"}}/>)}</div>
      <div className="champion-hero">
        <div className="champion-cup"><img src="/copa-arica.webp" width="160" height="240" alt="Copa del torneo"/></div>
        <div className="champion-copy">
          <p>{practice||demo?"ENSAYO · ":""}CAMPEÓN DEL TORNEO</p>
          <h2>{name(winner)}</h2>
          <div className="final-score">
            <span><Shirt fill={tone(a)} size={21}/>{name(a)}</span>
            <strong>{final.home} <i>–</i> {final.away}</strong>
            <span>{name(b)}<Shirt fill={tone(b)} size={21}/></span>
          </div>
          {final.home===final.away && <small>Victoria en desempate</small>}
        </div>
      </div>
      <div className="champion-label">Plantel campeón <span>Desliza <ChevronRight size={16}/></span></div>
      <div className="winner-cards">{state.picks.filter(p=>p.team===winner).map(p=>
        <button key={p.id} onClick={()=>{setSearch("");select(p.id);document.getElementById("my-card").scrollIntoView()}}>
          <PlayerCard player={p} team={name(winner)}/>
        </button>)}</div>
    </div>
    <div className="final-shortcuts">
      <a className="primary" href="#my-card"><IdCard size={20}/>Buscar mi tarjeta</a>
      <a className="secondary" href="#clasificacion"><ArrowDown size={18}/>Clasificación</a>
      <a className="secondary" href="#partidos"><ArrowDown size={18}/>Partidos</a>
    </div>
    <div className="medals">{[1,0,2].map(i=><div key={i} style={{"--medal":tone(rows[i].team)}}><b>{i+1}º</b>{name(rows[i].team)}</div>)}</div>
    <div className="final-tools">
      {state.event && <WhatsApp event={state.event} label="Compartir resultados"/>}
      <DownloadImage state={state} champion/><DownloadImage state={state}/>
    </div>
    <div className="final-grid">
      <div id="clasificacion"><h3>Clasificación final</h3>
        <table><thead><tr>{["Equipo","PJ","GF","GC","DG"].map(v=><th key={v}>{v}</th>)}</tr></thead>
          <tbody>{rows.map((r,i)=><tr key={r.team}><th><span>{i+1}º</span><Shirt size={18} fill={tone(r.team)}/> {name(r.team)}</th><td>{r.played}</td><td>{r.goals}</td><td>{r.against}</td><td>{r.goals-r.against}</td></tr>)}</tbody>
        </table>
        <div className="goal-tally"><div><b>{total}</b> Goles</div><div><b>{(total/4).toLocaleString("es-CL")}</b> Por partido</div></div>
        <dl className="record-list">
          <div><dt>Más goles</dt><dd>{leaders("goals",Math.max)}</dd></div>
          <div><dt>Menos goles recibidos</dt><dd>{leaders("against",Math.min)}</dd></div>
          <div><dt>Mejor media de cartas</dt><dd>{rows.filter(r=>rating(r.team)===favorite).map(r=>name(r.team)).join(", ")} · {favorite.toLocaleString("es-CL",{maximumFractionDigits:1})}</dd></div>
        </dl>
      </div>
      <div id="my-card"><h3>Encuentra tu tarjeta</h3>
        <input type="search" placeholder="Escribe tu nombre" aria-label="Buscar mi tarjeta" value={search} onChange={e=>{setSearch(e.target.value);select(null)}}/>
        {player ? <>
          <select aria-label="Jugador" value={player.id} onChange={e=>select(Number(e.target.value))}>
            {matches.map(p=><option key={p.id} value={p.id}>{p.name} · {name(p.team)}</option>)}
          </select>
          <div className="card-spotlight" key={player.id} style={{"--shirt":tone(player.team)}}><PlayerCard player={player} team={name(player.team)}/></div>
          <p>{rows.findIndex(r=>r.team===player.team)+1}º lugar · {name(player.team)}</p>
          <div className="final-tools">
            <DownloadImage player={player} state={state}/>
            {state.event && <WhatsApp event={state.event} player={player} label="Compartir tarjeta"/>}
          </div>
        </> : <p>No encontramos ese nombre.</p>}
      </div>
    </div>
  </section>;
}
