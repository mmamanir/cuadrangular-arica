import { playerUrl } from "../lib/player-mode";
import PortraitForm from "./portrait-form";
import { useEffect, useState, useRef } from "react";
import { Camera } from "lucide-react";
import { demoKey, demoRows, photoRequest } from "../lib/portrait-client";
import { positionLabel, teamName } from "../lib/tournament";
import { PlayerCard } from "./player-card";
import { eventTitle } from "../lib/event";

const searchKey = text => text.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu,"");

function CardPreview({state,players,index,select}) {
  const dialog=useRef(null);
  const player=players[index];
  const pick=state.picks.find(p=>p.id===player.id);
  function move(step) {
    select(players[(index+step+players.length)%players.length].id);
  }
  useEffect(()=>{dialog.current.showModal()},[]);
  return <dialog className="card-dialog photo-preview" ref={dialog} aria-label="Vista previa de tarjeta"
    onClose={()=>select(null)} onClick={e=>{if(e.target===dialog.current) dialog.current.close()}}
    onKeyDown={e=>{
      if(e.key==="ArrowLeft") move(-1);
      if(e.key==="ArrowRight") move(1);
    }}>
    <div className="card-view">
      <button aria-label="Cerrar tarjeta" onClick={()=>dialog.current.close()}>✕</button>
      <PlayerCard key={player.id} player={pick || player} team={pick ? teamName(state,pick.team) : "Por sortear"}/>
      <strong>{player.name}</strong>
      <p>{pick ? teamName(state,pick.team) : "Equipo por sortear"} · Nivel {player.level}/10</p>
      <div className="photo-navigation">
        <button className="secondary" disabled={players.length===1} onClick={()=>move(-1)}>← Anterior</button>
        <span aria-live="polite">{index+1} / {players.length}</span>
        <button className="secondary" disabled={players.length===1} onClick={()=>move(1)}>Siguiente →</button>
      </div>
    </div>
  </dialog>;
}

export function PhotosPanel({demo,state,onPhotos,refreshDraw}) {
  const [rows,setRows] = useState([]);
  const [open,setOpen] = useState(false);
  const [filter,setFilter] = useState("");
  const [photoFilter,setPhotoFilter] = useState("all");
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const [review,setReview] = useState(null);
  const [preview,setPreview]=useState(null);
  const scope = state.photoScope;
  const [upload,setUpload]=useState(null);
  const dialog=useRef(null);
  useEffect(()=>{
    if(upload) dialog.current.showModal();
    else dialog.current.close();
  },[upload]);
  async function saved() {
    setUpload(null);
    setReview(upload.player);
    setMessage("Foto guardada. Ya está lista para la carta y la cancha.");
    try {await refreshDraw();}
    catch(e){setMessage(e.message)}
  }
  function loadDemo() {
    const data = demoRows(state.roster);
    setRows(data);
    onPhotos(Object.fromEntries(data.map(r=>[r.player,r.image])));
  }
  useEffect(()=>{
    if (!demo) return;
    loadDemo();
    window.addEventListener("storage",loadDemo);
    return ()=>window.removeEventListener("storage",loadDemo);
  },[demo]);
  useEffect(()=>{
    if (!demo) setRows(state.preparation?.photoRows ?? []);
  },[demo,state.preparation?.photoRows]);
  async function change(action,player,row) {
    if (action==="remove" && !confirm("¿Eliminar la foto o invalidar el enlace de este jugador?")) return;
    setBusy(true);setMessage("");
    try {
      if (demo) {
        const key = demoKey(player);
        if (demoRows(state.roster).find(r=>r.player===player)?.version !== row.version) throw Error("La foto cambió. Revísala de nuevo.");
        localStorage.removeItem(key);
        loadDemo();
      } else {
        const result = await photoRequest({action,player,scope,version:row?.version});
        if (action === "batch") setMessage(result.created+" enlaces creados.");
        await refreshDraw();
      }
      setReview(null);
    } catch(e) {setMessage(e.message);}
    finally {setBusy(false);}
  }
  const byPlayer = new Map(rows.map(row=>[row.player,row]));
  const hasPhoto = player=>byPlayer.get(player.id)?.status==="ready";
  const count = state.roster.filter(hasPhoto).length;
  const query = searchKey(filter);
  const matches = state.roster.filter(p=>searchKey(p.name).includes(query));
  const ready = matches.filter(hasPhoto).length;
  const visible = matches.filter(p=>photoFilter==="all" || hasPhoto(p)===(photoFilter==="with"));
  const previewIndex=visible.findIndex(p=>p.id===preview);
  return <section className="photo-panel">
    {!demo && previewIndex>=0 && <CardPreview state={state} players={visible} index={previewIndex} select={setPreview}/>}
    <dialog className="portrait-dialog" ref={dialog} aria-label="Cargar foto como organizador" onClose={()=>setUpload(null)}>
      {upload && <><button type="button" className="secondary" onClick={()=>setUpload(null)}>Cerrar</button>
        <PortraitForm managed={upload} onSaved={saved}/></>}
    </dialog>
    <button className="photo-heading" aria-expanded={open} onClick={()=>{
      if (!open && !demo) refreshDraw().catch(e=>setMessage(e.message));
      setOpen(!open);
    }}>
      <Camera size={18}/> Fotografías <span>{count} / {state.roster.length} con foto</span><b>{open?"−":"+"}</b>
    </button>
    {open && <div className="photo-body">
      <p>{demo ? "Ensaya en este navegador. Al subir la foto, se actualizará la ficha. Las fotos se conservan al reiniciar el ensayo." :
      "Envía cada enlace en privado. Admite una carga durante 7 días. Las fotos se muestran al público cuando el jugador sale sorteado."}</p>
      {message && <p role="status">{message}</p>}
      {!demo && !scope ? <button className="primary" disabled={busy} onClick={()=>change("initialize")}>Habilitar fotos para esta nómina</button> :
      <><div className="photo-actions">{!demo && rows.length < state.roster.length && <button className="primary" disabled={busy} onClick={()=>change("batch")}>Crear enlaces faltantes</button>}
        <button className="secondary" disabled={busy} onClick={async()=>{
          setBusy(true);setMessage("");
          try {if(demo) loadDemo();else await refreshDraw();setMessage("Fotografías actualizadas.");}
          catch(e){setMessage(e.message)} finally {setBusy(false)}
        }}>Actualizar fotografías</button></div>

      <div className="photo-actions">
        <input type="search" placeholder="Buscar jugador" aria-label="Buscar jugador" value={filter} onChange={e=>setFilter(e.target.value)}/>
        <div className="photo-filters" role="group" aria-label="Filtrar por fotografía">
          {[["all","Todos",matches.length],["with","Con fotografía",ready],["without","Sin fotografía",matches.length-ready]].map(([key,label,total])=>
            <button type="button" key={key} aria-pressed={photoFilter===key} onClick={()=>setPhotoFilter(key)}>
              {label} <b>{total}</b>
            </button>)}
        </div>
      </div>
      {!visible.length && <p role="status">No hay jugadores con estos filtros.</p>}
      <div className="photo-list" key={photoFilter+":"+query}>{visible.map(p=>{
        const row=byPlayer.get(p.id);
        const image=row && row.status==="ready" && (row.image || playerUrl("/api/photos?image="+row.version));
        const expired = row?.expires && Number(row.expires)<Date.now();
        const url = typeof window !== "undefined" ? location.origin+playerUrl("/foto#"+(demo?"demo-"+p.id:row?.token)) : "";
        return <div className="photo-row" key={p.id}>
          <div><strong>{p.name}</strong><small>{positionLabel(p.position)} · {image ? "Foto lista" : expired?"Enlace vencido":row?"Enlace activo":"Sin foto"}</small></div>
          {demo ? <a className="secondary" href={url} target="_blank" rel="noreferrer">{image?"Cambiar foto":"Subir foto"}</a> : <button className="secondary" disabled={busy} onClick={()=>setUpload({
            player:p.id,name:p.name,position:p.position,scope,version:row?.version,replacing:!!image
          })}>{image?"Cambiar foto":"Subir foto"}</button>}
          {!demo && <button className="secondary" onClick={()=>setPreview(p.id)}>Ver tarjeta</button>}
          {image ? <button className="secondary" onClick={()=>setReview(review===p.id?null:p.id)}>{review===p.id?"Ocultar foto":"Ver foto"}</button> :
            demo ? null :
            <>{row && !expired && <><button className="secondary" onClick={async()=>{
              try {await navigator.clipboard.writeText(url);setMessage("Enlace copiado para "+p.name);}
              catch {window.prompt("Copia el enlace",url);}
            }}>Copiar</button>
            <a className="secondary" target="_blank" rel="noreferrer" href={"https://wa.me/?text="+encodeURIComponent("¡Hola, "+p.name+"! Sube tu retrato para "+(state.event?.title || eventTitle)+". Este enlace es personal y dura 7 días. "+url)}>WhatsApp</a></>}
            {(!row || expired) && <button className="secondary" disabled={busy} onClick={()=>change("invite",p.id,row)}>{row?"Renovar":"Crear enlace"}</button>}
            {row && <button className="secondary" disabled={busy} onClick={()=>change("remove",p.id,row)}>Revocar</button>}</>}
          {image && review===p.id && <div className="photo-review"><img src={image} alt={"Retrato de "+p.name}/>
            <button className="secondary" disabled={busy} onClick={()=>change("remove",p.id,row)}>Eliminar foto</button></div>}
        </div>;
      })}</div></>}
    </div>}
  </section>;
}
