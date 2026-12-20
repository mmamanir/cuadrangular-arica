import { playerUrl } from "../lib/player-mode";
import PortraitForm from "./portrait-form";
import { useEffect, useState, useRef } from "react";
import { Camera } from "lucide-react";
import { demoKey, demoRows, photoRequest } from "../lib/portrait-client";
import { positionLabel } from "../lib/tournament";
import { eventTitle } from "../lib/event";

export function PhotosPanel({demo,state,onPhotos,refreshDraw}) {
  const [rows,setRows] = useState([]);
  const [open,setOpen] = useState(false);
  const [filter,setFilter] = useState("");
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const [review,setReview] = useState(null);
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
    try {await reload();await refreshDraw();}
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
  async function reload(){
    const data = await photoRequest();
    if (data.scope !== scope) return refreshDraw();
    setRows(data.rows);
  }
  useEffect(()=>{
    if (!demo) reload().catch(e=>setMessage(e.message));
  },[open,scope,demo]);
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
        if (!["invite","batch"].includes(action)) await refreshDraw();
        if (action !== "initialize") await reload();
      }
      setReview(null);
    } catch(e) {setMessage(e.message);}
    finally {setBusy(false);}
  }
  const count = rows.filter(r=>r.status==="ready").length;
  return <section className="photo-panel">
    <dialog className="portrait-dialog" ref={dialog} aria-label="Cargar foto como organizador" onClose={()=>setUpload(null)}>
      {upload && <><button type="button" className="secondary" onClick={()=>setUpload(null)}>Cerrar</button>
        <PortraitForm managed={upload} onSaved={saved}/></>}
    </dialog>
    <button className="photo-heading" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <Camera size={18}/> Fotografías <span>{count} / {state.roster.length} con foto</span><b>{open?"−":"+"}</b>
    </button>
    {open && <div className="photo-body">
      <p>{demo ? "Ensaya en este navegador. Al subir la foto, se actualizará la ficha. Las fotos se conservan al reiniciar el ensayo." :
      "Envía cada enlace en privado. Admite una carga durante 7 días. Las fotos se muestran al público cuando el jugador sale sorteado."}</p>
      {message && <p role="status">{message}</p>}
      {!demo && !scope ? <button className="primary" disabled={busy} onClick={()=>change("initialize")}>Habilitar fotos para esta nómina</button> :
      <><div className="photo-actions">{!demo && rows.length < state.roster.length && <button className="primary" disabled={busy} onClick={()=>change("batch")}>Crear enlaces faltantes</button>}<input type="search" placeholder="Buscar jugador" aria-label="Buscar jugador" value={filter} onChange={e=>setFilter(e.target.value)}/>
        <button className="secondary" onClick={()=>{setMessage("");if(demo) loadDemo();else Promise.all([reload(),refreshDraw()]).catch(e=>setMessage(e.message));}}>Actualizar</button></div>

      <div className="photo-list">{state.roster.filter(p=>p.name.toLowerCase().includes(filter.toLowerCase())).map(p=>{
        const row=rows.find(r=>r.player===p.id);
        const image=row && row.status==="ready" && (row.image || playerUrl("/api/photos?image="+row.version));
        const expired = row?.expires && Number(row.expires)<Date.now();
        const url = typeof window !== "undefined" ? location.origin+playerUrl("/foto#"+(demo?"demo-"+p.id:row?.token)) : "";
        return <div className="photo-row" key={p.id}>
          <div><strong>{p.name}</strong><small>{positionLabel(p.position)} · {image ? "Foto lista" : expired?"Enlace vencido":row?"Enlace activo":"Sin foto"}</small></div>
          {demo ? <a className="secondary" href={url} target="_blank" rel="noreferrer">{image?"Cambiar foto":"Subir foto"}</a> : <button className="secondary" disabled={busy} onClick={()=>setUpload({
            player:p.id,name:p.name,position:p.position,scope,version:row?.version,replacing:!!image
          })}>{image?"Cambiar foto":"Subir foto"}</button>}
          {image ? <button className="secondary" onClick={()=>setReview(review===p.id?null:p.id)}>{review===p.id?"Ocultar foto":"Ver foto"}</button> :
            demo ? null :
            <>{row && !expired && <><button className="secondary" onClick={async()=>{
              try {await navigator.clipboard.writeText(url);setMessage("Enlace copiado para "+p.name);}
              catch {window.prompt("Copia el enlace",url);}
            }}>Copiar</button>
            <a className="secondary" target="_blank" rel="noreferrer" href={"https://wa.me/?text="+encodeURIComponent("¡Hola, "+p.name+"! Sube tu retrato para "+eventTitle+". Este enlace es personal y dura 7 días. "+url)}>WhatsApp</a></>}
            {(!row || expired) && <button className="secondary" disabled={busy} onClick={()=>change("invite",p.id,row)}>{row?"Renovar":"Crear enlace"}</button>}
            {row && <button className="secondary" disabled={busy} onClick={()=>change("remove",p.id,row)}>Revocar</button>}</>}
          {image && review===p.id && <div className="photo-review"><img src={image} alt={"Retrato de "+p.name}/>
            <button className="secondary" disabled={busy} onClick={()=>change("remove",p.id,row)}>Eliminar foto</button></div>}
        </div>;
      })}</div></>}
    </div>}
  </section>;
}
