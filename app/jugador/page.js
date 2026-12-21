"use client";
import { useEffect, useRef, useState } from "react";
import { players } from "../accounts-panel";
import { PasswordField } from "../password-field";
import { playerUrl } from "../../lib/player-mode";
import { eventTitle } from "../../lib/event";
import { PlayerCard } from "../player-card";
import { DownloadImage } from "../event-images";
import { eventPath } from "../../lib/events";
import { positionLabel,teamName,fixtureTeams } from "../../lib/tournament";
import { MATCH_LABELS } from "../scoreboard";
import "../pack.css";

export default function PlayerPage() {
  const [profile,setProfile]=useState(null);
  const [busy,setBusy]=useState(true);
  const [opening,setOpening]=useState(true);
  const [error,setError]=useState("");
  const initialRequest=useRef(null);
  async function refresh(data) {
    setBusy(true);setError("");
    try {
      if(data) await players(data);
      if(data?.action==="logout") setProfile(null);
      else setProfile(await players());
    } catch(e) {
      if(e.status===401) setProfile(null);
      if(data || e.status!==401) setError(e.message);
    } finally {setBusy(false);setOpening(false)}
  }
  useEffect(()=>{
    function openLink(){
      const link=new URLSearchParams(location.hash.slice(1)).get("acceso");
      if(link===null) return;
      window.history.replaceState(null,"",location.pathname+location.search);
      setOpening(true);setProfile(null);
      // Serialize exchanges if another player's link opens in this same tab.
      initialRequest.current=Promise.resolve(initialRequest.current).then(()=>refresh({action:"loginLink",link}));
    }
    openLink();
    initialRequest.current ??= refresh();
    window.addEventListener("hashchange",openLink);
    return ()=>window.removeEventListener("hashchange",openLink);
  },[]);
  const draw=profile?.draw;
  const pick=draw?.picks.find(p=>p.id===profile.id);
  return <main className="photo-upload profile">
    <a href="/"><img width="70" src="/club.webp" alt={`${eventTitle} · Inicio`}/></a>
    <small>{draw?.event?.title || eventTitle}</small>
    {error && <p role="alert">{error}</p>}
    {opening ? <p role="status">Abriendo tu perfil…</p> : !profile ? <><h1>Acceso de jugadores</h1>
      <form onSubmit={e=>{
        e.preventDefault();
        const fields=new FormData(e.currentTarget);
        refresh({action:"login",username:fields.get("username"),password:fields.get("password")});
      }}>
        <label>Usuario<input required name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} /></label>
        <label htmlFor="password">Contraseña</label><PasswordField/>
        <button className="primary" disabled={busy}>{busy?"Ingresando…":"Entrar"}</button>
        <p>También puedes abrir el enlace personal que te envió el organizador por WhatsApp.</p>
      </form></> :
      <><small>{positionLabel(profile.position)} · {profile.practice?"Ensayo":"Torneo oficial"}</small><h1>{profile.name}</h1>
      {pick ? <>
        <PlayerCard player={pick} team={teamName(draw,pick.team)}/>
        <DownloadImage state={draw} player={pick}/>
        <h2>{teamName(draw,pick.team)}</h2>
        <details className="profile-squad"><summary>Mis compañeros</summary>
          {draw.picks.filter(p=>p.team===pick.team && p.id!==pick.id).map(p=><div key={p.id}>{p.name}<small>{positionLabel(p.position)}</small></div>)}
          {draw.picks.filter(p=>p.team===pick.team).length===1 && <p>Esperando compañeros</p>}
        </details>
        {MATCH_LABELS.map((label,i)=>{
          const teams=fixtureTeams(draw,i);
          return teams.includes(pick.team) && <div className="profile-match" key={label}><span>{label} · {draw.times[i] || "Por definir"}</span>
            <strong>{teamName(draw,teams[0])} {draw.matches[i]?` ${draw.matches[i].home} – ${draw.matches[i].away} `:" vs. "} {teamName(draw,teams[1])}</strong></div>;
        })}</> : <p>Tu carta y equipo aparecerán cuando salgas en el sorteo oficial.</p>}
      {profile.photo && <img className="profile-photo" src={profile.photo.src} alt="Mi fotografía"/>}
      {(!draw.done || profile.practice) && <><details><summary>Solicitar corrección de nombre</summary>
        {profile.requestedName && <p>Pendiente de revisión: {profile.requestedName}</p>}
        <form onSubmit={e=>{e.preventDefault();refresh({action:"requestName",name:new FormData(e.currentTarget).get("name")})}}>
          <label>Nombre correcto<input name="name" required maxLength={80} defaultValue={profile.requestedName || profile.name}/></label>
          <button className="secondary" disabled={busy}>Enviar solicitud</button>
        </form></details>
      <p>{!profile.photo?"Falta tu fotografía":"Foto lista"}</p>
      <a href={playerUrl("/foto#perfil")} className="primary" onClick={e=>{
        if(profile.photo && !confirm("La nueva foto reemplazará a la anterior en tu carta y en la cancha. ¿Continuar?")) e.preventDefault();
      }}>{profile.photo?"Cambiar fotografía":"Subir fotografía"}</a></>}
      <div className="photo-actions"><button className="secondary" disabled={busy} onClick={()=>refresh()}>Actualizar</button>
        <button className="secondary" disabled={busy} onClick={()=>refresh({action:"logout"})}>Cerrar sesión</button></div></>}
    <a href={profile?.practice?"/ensayo/en-vivo":eventPath(draw?.event)+(draw?.done && pick?"?jugador="+pick.id:"")}>{draw?.done?"Ver resultados y tarjetas":"Ver sorteo en vivo"} →</a>
  </main>;
}
