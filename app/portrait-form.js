"use client";
import { useEffect, useRef, useState } from "react";
import { playerUrl } from "../lib/player-mode";
import { DEMO_ROSTER } from "../lib/demo-roster";
import { eventTitle } from "../lib/event";
import { positionLabel } from "../lib/tournament";
import { cutout, demoKey, paint, photoRequest, readPhoto } from "../lib/portrait-client";

export default function PortraitForm({managed,onSaved}) {
  const [player,setPlayer] = useState(managed);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState("");
  const [done,setDone] = useState(false);
  const [photo,setPhoto] = useState(null);
  const [remove,setRemove] = useState(true);
  const [zoom,Z] = useState(1), [x,X] = useState(0), [y,Y] = useState(0);
  const canvas = useRef();
  useEffect(()=>{
    if (managed) return;
    const token = location.hash.slice(1);
    if (token==="perfil") {
      fetch(playerUrl("/api/players"),{cache:"no-store"}).then(async r=>{
        if(!r.ok) throw Error("Inicia sesión como jugador.");
        const {name,position}=await r.json();
        setPlayer({name,position,self:true});
      }).catch(e=>setError(e.message));
      return;
    }
    if (/^demo-\d+$/.test(token)) {
      const id = Number(token.slice(5));
      if (DEMO_ROSTER[id-1]) return void setPlayer({...DEMO_ROSTER[id-1],id});
    }
    photoRequest({action:"check",token}).then(data=>setPlayer({...data,token})).catch(e=>setError(e.message));
  },[]);
  useEffect(()=>{
    if (photo && canvas.current) paint(canvas.current,remove && photo.cut || photo.source,zoom,x,y);
  },[photo,remove,zoom,x,y]);
  async function select(file) {
    if (!file) return;
    setBusy("Preparando tu retrato…"); setError(""); setPhoto(null);
    try {
      const source = await readPhoto(file);
      Z(1); X(0); Y(0); setRemove(true);
      let cut;
      try {
        cut = await Promise.race([cutout(source),new Promise((_,reject)=>setTimeout(reject,20000))]);
      } catch { setError("No se pudo quitar el fondo. Puedes usar el recorte con fondo o probar otra foto."); }
      if (cut) {Z(cut.zoom); X(cut.x); Y(cut.y);}
      setPhoto({source,cut:cut?.canvas});
    } catch { setError("Prueba con una imagen JPG, PNG o WebP de hasta 15 MB."); }
    finally {setBusy("");}
  }
  async function send(event) {
    event.preventDefault(); setBusy("Guardando…"); setError("");
    try {
      const image = canvas.current.toDataURL("image/webp",.86);
      if (managed) {
        await photoRequest({action:"organizerUpload",player:managed.player,scope:managed.scope,version:managed.version,image,consent:true});
        onSaved();
        return;
      }
      if (player.id) {
        localStorage.setItem(demoKey(player.id),JSON.stringify({image,status:"ready",version:Date.now()}));
      } else await photoRequest({action:player.self?"self":"send",token:player.token,image,consent:true});
      setDone(true);
    } catch(e) { setError(player.id ? "Sin espacio disponible en este navegador." : e.message); }
    finally {setBusy("");}
  }
  return <div className="photo-upload">
    {!managed && <img width="74" src="/club.webp" alt="Fútbol 2.0 SUD"/>}
    <small>{player?.id ? "DEMO · SOLO EN ESTE NAVEGADOR" : eventTitle}{player && ` · ${positionLabel(player.position)}`}</small>
    {player ? <>
      <h1>{done ? "Foto enviada" : player.name}</h1>
      {done ? <><p>Tu foto ya está lista. Aparecerá en tu carta y en la cancha cuando salgas en el sorteo.</p>
        {player.id && <a className="primary" href="/demo">Volver a la demo</a>}{player.self && <a className="primary" href={playerUrl("/jugador")}>Mi perfil</a>}</> :
      <form onSubmit={send}>
        {managed?.replacing && <p role="alert">La nueva foto reemplazará a la anterior en cuanto la envíes.</p>}
        <p>De frente, con luz natural y fondo liso. Deja espacio sobre el pelo y muestra los hombros.</p>
        {photo && <><canvas ref={canvas} width="512" height="512"/>
          {photo.cut && <label><input type="checkbox" checked={remove} onChange={e=>setRemove(e.target.checked)}/> Quitar fondo</label>}
          {[[zoom,Z,.7,3,"Zoom"],[x,X,-60,60,"Horizontal"],[y,Y,-100,100,"Vertical"]].map(([value,set,min,max,label])=>
            <label key={label}>{label}<input type="range" min={min} max={max} step=".01" value={value} onChange={e=>set(Number(e.target.value))}/></label>)}</>}
        <div className="photo-actions">{["Tomar foto","Galería"].map((label,i)=>
          <label className="secondary" key={label}>{label}<input type="file" disabled={!!busy} accept="image/jpeg,image/png,image/webp"
            capture={i ? undefined : "user"} onChange={e=>{select(e.target.files[0]);e.target.value="";}}/></label>)}</div>
        {photo && <><label><input required type="checkbox"/> {managed ? "Tengo autorización para guardar esta foto y mostrarla en los sorteos y tableros públicos del torneo." : player.id ? "Guardar este retrato en este navegador para la demo." : "Autorizo guardar mi retrato en mi ficha y mostrarlo en los ensayos, sorteos y tableros públicos de los torneos en que participe."}</label>
          <button className="primary" disabled={!!busy}>Enviar fotografía</button></>}
      </form>}</> : !error && <p>Verificando enlace…</p>}
    {busy && <p role="status">{busy}</p>}{error && <p role="alert">{error}</p>}
  </div>;
}
