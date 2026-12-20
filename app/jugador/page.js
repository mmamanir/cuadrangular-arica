"use client";
import { useEffect, useRef, useState } from "react";
import { players } from "../accounts-panel";
import { playerUrl } from "../../lib/player-mode";
import { eventTitle } from "../../lib/event";
import { PlayerCard } from "../player-card";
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
    <a href="/"><img width="70" src="/club.png" alt={`${eventTitle} · Inicio`}/></a>
    <small>{eventTitle}</small>
    {error && <p role="alert">{error}</p>}
    {opening ? <p role="status">Abriendo tu perfil…</p> : !profile ? <><h1>Acceso de jugadores</h1>
      <form onSubmit={e=>{
        e.preventDefault();
        const fields=new FormData(e.currentTarget);
        refresh({action:"login",username:fields.get("username"),password:fields.get("password")});
      }}>
        <label>Usuario<input required name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} /></label>
        <label>Clave<input required type="password" name="password" autoComplete="current-password"/></label>
        <button className="primary" disabled={busy}>Entrar</button>
        <p>También puedes abrir el enlace personal que te envió el organizador por WhatsApp.</p>
      </form></> :
      <><small>{positionLabel(profile.position)} · {profile.practice?"Ensayo":"Torneo oficial"}</small><h1>{profile.name}</h1>
      {pick ? <>
        <PlayerCard player={pick} team={teamName(draw,pick.team)}/>
        <h2>{teamName(draw,pick.team)}</h2>
        <p>{draw.picks.filter(p=>p.team===pick.team && p.id!==pick.id).map(p=>p.name).join(" · ") || "Esperando compañeros"}</p>
        {MATCH_LABELS.map((label,i)=>{
          const teams=fixtureTeams(draw,i);
          return teams.includes(pick.team) && <p key={label}>{label} · {draw.times[i] || "Por definir"} · {teams.map(t=>teamName(draw,t)).join(" vs. ")}</p>;
        })}</> : <p>Tu carta y equipo aparecerán cuando salgas en el sorteo oficial.</p>}
      {profile.photo && <img className="profile-photo" src={profile.photo.src} alt="Mi fotografía"/>}
      <details><summary>Solicitar corrección de nombre</summary>
        {profile.requestedName && <p>Pendiente de revisión: {profile.requestedName}</p>}
        <form onSubmit={e=>{e.preventDefault();refresh({action:"requestName",name:new FormData(e.currentTarget).get("name")})}}>
          <label>Nombre correcto<input name="name" required maxLength={80} defaultValue={profile.requestedName || profile.name}/></label>
          <button className="secondary" disabled={busy}>Enviar solicitud</button>
        </form></details>
      <p>{!profile.photo?"Falta tu fotografía":"Foto lista"}</p>
      <a href={playerUrl("/foto#perfil")} className="primary" onClick={e=>{
        if(profile.photo && !confirm("La nueva foto reemplazará a la anterior en tu carta y en la cancha. ¿Continuar?")) e.preventDefault();
      }}>{profile.photo?"Cambiar fotografía":"Subir fotografía"}</a>
      <div className="photo-actions"><button className="secondary" disabled={busy} onClick={()=>refresh()}>Actualizar</button>
        <button className="secondary" disabled={busy} onClick={()=>refresh({action:"logout"})}>Cerrar sesión</button></div></>}
    <a href={profile?.practice?"/ensayo/en-vivo":"/en-vivo"}>Ver sorteo en vivo →</a>
  </main>;
}
