"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AccountsPanel } from "./accounts-panel";
import { PasswordField } from "./password-field";
import { EventHeading } from "./event-title";
import { PreparationPanel,CopyTeams } from "./organizer-summary";
import { eventTitle } from "../lib/event";
import { PhotosPanel } from "./photos-panel";
import { DemoPhotos, MAX_CARD_WAIT_MS, PlayerCard } from "./player-card";
import { cardLines } from "../lib/player-card";
import Link from "next/link";
import { ArrowDown, ArrowDownToLine, Check, ContactRound, Radio, Share2, ShieldCheck, Sparkles } from "lucide-react";
import { DEMO_ROSTER } from "../lib/demo-roster";
import { TOTAL, SLOTS, applyCommand, drawPresentation, eligibleForSlot, emptyDraw, makeDraw, stageOf } from "../lib/tournament";
import { DrawControls, STEPS } from "./draw-controls";
import { CARD_READ_MS, DrawReveal, getReveal } from "./draw-reveal";
import { LAST_PLACE_MS, WHEEL_PLAYBACK_MS } from "../lib/tournament";
import { BoardHeading, Brand, MatchBoard, TeamsBoard } from "./scoreboard";
import { QuickDrawButtons, QuickDrawShow } from "./quick-draw";
import { TeamShow } from "./team-show";
import { AdminPanel } from "./admin-panel";
import { organizerLogin } from "../lib/roles";
import { EventHub,TournamentFinal } from "./event-hub";
import { eventPath } from "../lib/events";

const DEMO_KEY = "arica:demo:v2";
const defaultDemo = makeDraw(DEMO_ROSTER);

function restoreDemo() {
  const current = localStorage.getItem(DEMO_KEY);
  const saved = JSON.parse(current ?? localStorage.getItem("arica:demo:v1"));
  if (saved?.roster?.length !== TOTAL || !Array.isArray(saved.history)) return defaultDemo;
  const upgradePlayers = (players) => players.map((player) => ({
    ...player, name:DEMO_ROSTER[player.id - 1].name, level: DEMO_ROSTER[player.id - 1].level,
  }));
  const upgrade = (snapshot) => ({
    ...snapshot, roster: upgradePlayers(snapshot.roster), picks: upgradePlayers(snapshot.picks),
  });
  return { ...upgrade(saved), history: saved.history.map(upgrade) };
}

function CardEditor({player,execute,busy}) {
  const [name,setName]=useState(player.cardName || "");
  const cardName=name.trim().replace(/\s+/g," ");
  return <form className="card-editor" onSubmit={e=>{
    e.preventDefault();
    execute({type:"cardName",player:player.id,name:cardName});
  }}>
    <PlayerCard player={{...player,cardName}} team="Vista previa"/>
    <div>
      <label>Nombre en la carta de {player.name}
        <input value={name} maxLength={42} onChange={e=>setName(e.target.value)}
          placeholder={cardLines({...player,cardName:null}).join(" ")}/>
      </label>
      <p>Vacío usa el nombre automático. El nombre registrado se conserva.</p>
      {!player.team && <p>Estos atributos se mantendrán al sortear al jugador.</p>}
      <button className="secondary" type="button" onClick={()=>setName("")}>Automático</button>
      <button className="primary" disabled={busy || cardName===(player.cardName||"")}>Guardar carta</button>
    </div>
  </form>;
}

function NameCorrections({state,execute,busy}) {
  const [editing,setEditing]=useState(null);
  const pending=Object.keys(state.nameRequests || {}).length;
  return <details className="photo-panel"><summary className="photo-heading"><ContactRound size={19}/> Corregir nombres y cartas {pending>0 && `(${pending} pendientes)`}</summary>
    <div className="photo-body"><div className="photo-list">{state.roster.map(p=>{
      const requested=state.nameRequests?.[p.id];
      return <div key={p.id+":"+p.name+":"+requested}><form className="photo-row" onSubmit={e=>{
        e.preventDefault();execute({type:"rename",player:p.id,name:new FormData(e.currentTarget).get("name")});
      }}><label>{p.name} · #{p.id}{requested && " · Solicitud pendiente"} <input name="name" required maxLength={80} defaultValue={requested || p.name}/></label>
        <button disabled={busy} className="secondary">{requested?"Aprobar corrección":"Guardar nombre"}</button>
        {requested && <button disabled={busy} type="button" className="secondary" onClick={()=>execute({type:"rejectName",player:p.id})}>Rechazar</button>}
        <button type="button" className="secondary" aria-expanded={editing===p.id} onClick={()=>setEditing(editing===p.id ? null : p.id)}>
          {editing===p.id ? "Cerrar vista previa" : "Carta · "+cardLines(p).join(" ")}
        </button>
      </form>
      {editing===p.id && <CardEditor key={p.cardName || "auto"} player={state.picks.find(person=>person.id===p.id) || p} execute={execute} busy={busy}/>}
      </div>;
    })}</div></div></details>;
}

function randomIndex(size) {
  const limit = 2 ** 32 - (2 ** 32 % size);
  const value = new Uint32Array(1);
  do { crypto.getRandomValues(value); } while (value[0] >= limit);
  return value[0] % size;
}

function Login({ onLogin, busy, practice, dashboard }) {
  return <section className="login control-panel" aria-labelledby="login-title">
    <div className="panel-header"><span><ShieldCheck size={19} /></span><div><small>{practice ? "Ensayo general" : "Sorteo oficial"}</small><h2 id="login-title">{dashboard ? "Acceso del administrador" : "Acceso del organizador"}</h2></div></div>
    <form onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const username=form.get("username").trim().toLowerCase();
      const email=username==="admin" ? "administrador@example.com" : username==="org" ? organizerLogin : username;
      onLogin(email, form.get("password"));
    }}>
      <label htmlFor="username">Usuario o correo</label>
      <input id="username" name="username" autoCapitalize="none" spellCheck={false} placeholder={dashboard ? "admin" : "org"} autoComplete="username" required />
      <label htmlFor="password">Contraseña</label>
      <PasswordField/>
      <button className="primary" disabled={busy}>{dashboard ? "Entrar al panel" : "Entrar al sorteo"}</button>
    </form>
  </section>;
}

async function request(url, options) {
  const response = await fetch(url, { ...options, cache: "no-store" });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || data.message || "No se pudo completar la solicitud.");
    error.status = response.status;
    throw error;
  }
  return data;
}

export function TournamentApp({ mode, practice = false, eventId }) {
  const dashboard = mode === "admin";
  const api = "/api/tournament?mode=" + (practice ? "practice":"official") + (dashboard ? "&admin=1" : "") + (eventId?"&event="+encodeURIComponent(eventId):"");
  const privateUrl = api + "&organizer=1";
  const demo = mode === "demo";
  const live = mode === "live";
  const [state, setState] = useState(demo ? defaultDemo : emptyDraw);
  const liveUrl = practice ? "/ensayo/en-vivo" : eventPath(state.event);
  const finished=state.done && !demo && !practice;
  const [reviewRoster,setReviewRoster]=useState(null);
  const [photos,setPhotos] = useState({});
  const clockOffset=useRef(0);
  const [revision, setRevision] = useState(0);
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [connected, setConnected] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [reveal, setReveal] = useState(null);
  const [wheelFinished, setWheelFinished] = useState(null);
  const [batch, setBatch] = useState(null);
  const finishBatch = useCallback(() => setBatch(null), []);
  const drawMode = demo ? "Demo" : practice ? "Ensayo" : "Sorteo oficial";
  const inFlight = useRef(false);
  const nextRevealKey = useRef(0);
  const stage = stageOf(state);
  const presentation=drawPresentation(state.presentation);
  const wheelRevealing=presentation==="wheel" && reveal?.type==="player" &&
    drawPresentation(reveal.player.presentation)==="wheel" && wheelFinished!==reveal.key;
  const queuedLast=wheelRevealing && state.picks.at(-2)?.id===reveal.player.id;
  const wheelState=queuedLast ? {...state,picks:state.picks.slice(0,-1)} : state;
  const visibleState=wheelRevealing ? {...wheelState,picks:wheelState.picks.slice(0,-1)} : state;
  const closing=visibleState.picks.length===TOTAL && !Object.keys(state.colors).length && state.closing!=="colors";
  const waitingForKit=state.picks.length===TOTAL && !Object.keys(state.colors).length && state.closing==="colors";
  const queuedPlayer=queuedLast ? state.picks.at(-1) : null;
  const liveDisplay=useRef(null);
  const onDisplay=useCallback(ms=>liveDisplay.current?.(ms),[]);
  const finishWheel=useCallback(key=>{
    setWheelFinished(key);
    if (queuedPlayer) setReveal({type:"player",player:queuedPlayer,key:++nextRevealKey.current});
  },[queuedPlayer]);
  const preparingRoster=stage==="roster" || (stage==="players" && !practice && !demo && !state.confirmed);
  const stepIndex = STEPS.findIndex((step) => step.id === stage);
  const jumpLabel=preparingRoster ? "Ir a nómina" : stage==="players" ? "Ir al sorteo" :
    closing ? "Ver equipos" : "Ir a "+STEPS[stepIndex].label.toLowerCase();
  function celebrate(previous, next) {
    if (drawPresentation(previous.presentation) !== drawPresentation(next.presentation) && previous.picks.length === next.picks.length) setReveal(null);
    if (next.batchStart != null && next.picks.length > previous.picks.length && previous.picks.length <= next.batchStart) {
      setReveal(null);
      setBatch({ start: next.batchStart, state: next, key: ++nextRevealKey.current });
      return;
    }
    if (next.picks.length < previous.picks.length) setBatch(null);
    const doublePick=next.picks.length===previous.picks.length+2 &&
      drawPresentation(next.picks.at(-1)?.presentation)==="wheel";
    const event = getReveal(previous, doublePick ? {...next,picks:next.picks.slice(0,-1)} : next);
    if (event) setReveal({ ...event, key: ++nextRevealKey.current });
    else if (next.picks.length < previous.picks.length
      || Object.keys(next.colors).length < Object.keys(previous.colors).length
      || next.pairings.length < previous.pairings.length
      || (!next.matches[3] && previous.matches[3])) setReveal(null);
  }

  function onAccountsChange(accounts) {
    setState(current=>({...current,preparation:{...current.preparation,accounts}}));
  }

  function update(data, animate = false) {
    if (data.serverTime) clockOffset.current=data.serverTime-Date.now();
    if (animate) celebrate(state, data.state);
    else setReveal(null);
    setState(data.state);
    setRevision(data.revision);
  }

  useEffect(() => {
    if (demo) {
      try {
        setState(restoreDemo());
      } catch {}
      setReady(true);
      return;
    }
    let active = true;
    let refreshing = false;
    let previous = null;
    let target = null;
    let playbackTimer;

    function publish(snapshot) {
      if (previous) celebrate(previous, snapshot);
      previous = snapshot;
      setState(snapshot);
    }

    function advanceLive() {
      playbackTimer = undefined;
      liveDisplay.current=null;
      const count = previous.picks.length;
      if (count >= target.picks.length) {
        publish(target);
        return;
      }
      // Use the roster as it stood at this pick so the pitch never shows future teammates.
      const nextPlayer=target.picks[count];
      const nextSlot=SLOTS[count+1];
      const samePosition=nextSlot?.position===nextPlayer.position;
      const pool=count+1===target.picks.length ? target.wheelPool
        : target.picks[count+1].wheelPool ??
          (samePosition ? nextPlayer.wheelPool?.filter(player=>player.id!==nextPlayer.id) : []);
      publish({ ...previous, closing:target.closing, presentation:drawPresentation(nextPlayer.presentation), wheelPool:pool,
        rosterCount: target.rosterCount, picks: target.picks.slice(0, count + 1) });
      const wheelDuration = samePosition ? WHEEL_PLAYBACK_MS : LAST_PLACE_MS;
      const duration = drawPresentation(nextPlayer.presentation) === "wheel" ? wheelDuration : CARD_READ_MS + 1300;
      // Let a slow spectator read the entire card before playing the next pick.
      const lastPack=count+1===TOTAL && drawPresentation(nextPlayer.presentation)!=="wheel";
      if(!lastPack) liveDisplay.current=ms=>{
        if(!active || playbackTimer===undefined) return;
        liveDisplay.current=null;
        window.clearTimeout(playbackTimer);
        playbackTimer=window.setTimeout(advanceLive,ms);
      };
      playbackTimer = window.setTimeout(advanceLive, lastPack ? duration : duration+MAX_CARD_WAIT_MS+1000);
    }

    function receiveLive(snapshot) {
      target = snapshot;
      if (snapshot.picks.length===TOTAL && (snapshot.batchStart==null || typeof snapshot.closing==="string")) setBatch(null);
      if (!previous) {
        publish(snapshot);
        return;
      }
      const corrected = previous.picks.some((pick, index) => {
        const current = snapshot.picks[index];
        return pick.id !== current?.id || pick.cardSeed !== current?.cardSeed;
      });
      // After a correction or a long disconnection, return to the current draw.
      if (corrected || snapshot.closing==="summary" || snapshot.closing==="colors" || snapshot.batchStart != null || snapshot.picks.length - previous.picks.length > 4) {
        window.clearTimeout(playbackTimer);
        playbackTimer = undefined;
        publish(snapshot);
      } else if (playbackTimer === undefined) {
        advanceLive();
      }
    }

    async function refresh() {
      if (refreshing) return;
      refreshing = true;
      try {
        const data = await request(live ? api : privateUrl);
        if (!active) return;
        if (data.serverTime) clockOffset.current=data.serverTime-Date.now();
        setRevision(data.revision);
        if (live) {
          receiveLive(data.state);
          if(data.state.archived) clearInterval(timer);
          setConnected(true);
          setError("");
        } else {
          setState(data.state);
          setSignedIn(true);
        }
      } catch (problem) {
        if (!active) return;
        if (live) setConnected(false);
        if (eventId && problem.status===404) {
          setState(emptyDraw()); setError(problem.message); return;
        }
        if (problem.status !== 401) setError(live ? "Sin conexión con el tablero. Reintentando…" : problem.message);
      } finally {
        refreshing = false;
        if (active) setReady(true);
      }
    }
    refresh();
    const timer = live ? setInterval(refresh, 2200) : undefined;
    return () => {
      active = false;
      clearInterval(timer);
      clearTimeout(playbackTimer);
      liveDisplay.current=null;
    };
  }, [demo, live, practice,eventId]);

  function saveDemo(draw) {
    setState(draw);
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(draw)); } catch {
      setNotice("La demo sigue disponible, pero este navegador no pudo guardar el avance.");
    }
  }

  async function perform(action, success) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      if (success) setNotice(success);
    } catch (problem) {
      if (problem.status === 409) {
        try { update(await request(privateUrl)); } catch {}
      }
      if (problem.status === 401 || (dashboard && problem.status === 403)) {
        setSignedIn(false);
        setState(emptyDraw());
      }
      setError(problem.message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function refreshAll() {
    return perform(async()=>{
      await refreshDraw();
      setNotice("Todo actualizado a las "+new Date().toLocaleTimeString("es-CL"));
    });
  }

  async function refreshDraw() {
    const data=await request(privateUrl);
    update(data);
  }

  function execute(command) {
    const spin = command.type === "pick" && presentation !== "wheel" && command.id == null
      && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    async function waitForDraw() {
      if (spin) await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    if (demo) {
      perform(async () => {
        if (spin) setDrawing(true);
        try {
          let candidates;
          if (command.type==="pick" || command.type==="pickBatch") {
            const {ids}=await request("/api/demo",{
              method:"POST",headers:{"Content-Type":"application/json"},
              body:JSON.stringify({command,picked:state.picks.map(player=>player.id),presentation:state.presentation})
            });
            candidates=draw=>eligibleForSlot(draw).filter(player=>player.id===ids[draw.picks.length-state.picks.length]);
          }
          const next = applyCommand(state, command, randomIndex,candidates);
          await waitForDraw();
          celebrate(state, next);
          saveDemo(next);
        } finally {
          if (spin) setDrawing(false);
        }
      });
      return;
    }
    perform(async () => {
      if (spin) setDrawing(true);
      try {
        const [data] = await Promise.all([request(api, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ command, revision }),
        }), waitForDraw()]);
        update(data, !dashboard);
        if (command.type==="newEvent" || command.type==="finish") {
          setReviewRoster(null);
          window.scrollTo(0,0);
        }
      } finally {
        if (spin) setDrawing(false);
      }
    }, "Cambios guardados");
  }

  function upload(file,reviewAll=false,choices={}) {
    if(state.roster.length && !reviewRoster && !confirm(`¿Reemplazar la nómina del ${practice?"ensayo y borrar sus jugadas":"borrador oficial"} con ${file?.name ?? "la lista ingresada"}?`)) return;
    perform(async () => {
      const body = new FormData();
      if (file) body.set("file", file);
      body.set("revision", String(revision));
      body.set("reviewAll",reviewAll?"1":"0");
      body.set("choices",JSON.stringify(choices));
      const data=await request(api, file ? {method:"POST",body} : {
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({revision,command:{type:"importDraft",choices,reviewAll}})
      });
      if(data.pending) {
        setReviewRoster({file,reviewAll,pending:data.pending});
        return;
      }
      setReviewRoster(null);
      update(data);
      const {recovered,added,accounts,photos}=data.summary;
      setNotice(`Nómina cargada · ${recovered} fichas recuperadas · ${added} nuevas · ${accounts} cuentas · ${photos} fotos`);
    });
  }

  function login(email, password) {
    perform(async () => {
      try {
        await request("/api/auth/sign-in/email", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, rememberMe: false }),
        });
      } catch (problem) {
        if ([400, 401, 403].includes(problem.status)) {
          throw new Error("El usuario o la contraseña son incorrectos.");
        }
        throw problem;
      }
      update(await request(privateUrl));
      setSignedIn(true);
    });
  }

  function logout() {
    perform(async () => {
      await request("/api/auth/sign-out", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
      });
      setSignedIn(false);
      setReviewRoster(null);
      setState(emptyDraw());
      setReveal(null);
    });
  }

  async function share() {
    const url = new URL(liveUrl, window.location.href).href;
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Enlace copiado");
    } catch {
      setNotice(url);
    }
  }

  return <>
    <header className="top-bar">
      <div className="top-inner">
        <Link href="/" aria-label={`${state.event?.title || eventTitle}, inicio`}><Brand/></Link>
        <nav aria-label="Modos del torneo">
          <Link href="/ensayo" aria-current={practice && !live ? "page" : undefined}>Ensayo</Link>
          <Link href="/organizador" aria-current={!dashboard && !practice && signedIn ? "page" : undefined}>Oficial</Link>
          <Link href={liveUrl} aria-current={live ? "page" : undefined}><Radio size={15} /> {finished?"Resultados":"En vivo"}</Link>
        </nav>
      </div>
    </header>
    <main className={`shell${finished?" results-shell":""}${dashboard?" admin-shell":""}${!dashboard && ready && stage !== "roster" && !state.done ? " tournament-active" : ""}${stage === "players" ? " drawing-players" : ""}`}>
      <section className="hero">
        <div className="hero-content">
          <span className={`mode-tag ${live && connected && !finished ? "on-air" : ""}`}>
            {demo ? <Sparkles size={14} /> : <Radio size={14} />}
            {finished ? "Torneo finalizado" : dashboard ? "Administrador" : demo ? "Modo demo" : practice ? "Ensayo general" : live ? connected ? "En vivo · Oficial" : "Tablero oficial" : "Sorteo oficial"}
          </span>
          {state.event && state.event.title!==eventTitle ? <h1 style={{overflowWrap:"anywhere"}}>{state.event.title}</h1> : <EventHeading />}
          <p>{[state.event?.date?.split("-").reverse().join("/"),state.event?.place,state.event?.description].filter(Boolean).join(" · ") || (finished ? "Torneo finalizado · Resultados y tarjetas" : dashboard ? "Revisa la configuración y administra el sorteo oficial." : demo ? "Ensaya el sorteo con 44 jugadores ficticios." : live ? "Sigue el sorteo, los cruces y los resultados." : "Carga tu nómina y organiza el sorteo del torneo.")}</p>
        </div>
        {(signedIn || live || demo) && <div className="hero-actions">
          {demo ? <a className="hero-link" href="/demo-jugadores.xlsx" download><ArrowDownToLine size={17} /> Excel de ejemplo</a>
            : <button className="hero-link" onClick={share}><Share2 size={17} /> Copiar enlace</button>}
          {signedIn && <button className="hero-link" disabled={busy} onClick={logout}>Cerrar sesión</button>}
        </div>}
      </section>

      {state.event?.cover && <img className="event-cover" src={state.event.cover} alt="Portada del torneo"/>}
      {practice && <div className="practice-banner">Ensayo general · Resultados no oficiales</div>}
      {signedIn && !dashboard && <div className="draw-context">
        {!finished && <a className="jump-draw" href="#sorteo"><ArrowDown size={16}/> {jumpLabel}</a>}
        {state.isAdmin && <a href="/administrador">Panel de administrador</a>}
        <a className="switch-environment" href={practice ? "/organizador" : "/ensayo"}>{practice ? "Ir al oficial" : "Ir al ensayo"} →</a>
      </div>}
      {error && <div role="alert" className="message error">{error}</div>}
      {notice && <div role="status" className="message"><Check size={16} /> {notice}</div>}
      {signedIn && !practice && <EventHub state={state} execute={execute} busy={busy} admin={dashboard}/>}
      {state.done && <DemoPhotos.Provider value={demo ? photos : null}>
        <TournamentFinal state={state} practice={practice} demo={demo}/>
      </DemoPhotos.Provider>}

      {!ready ? <p role="status" className="loading">Cargando torneo…</p>
        : !demo && !live && !signedIn ? <Login practice={practice} dashboard={dashboard} onLogin={login} busy={busy} />
        : dashboard ? <AdminPanel state={state} busy={busy} execute={execute}
            refresh={refreshAll}>
            {!finished && !!state.roster.length && <NameCorrections state={state} execute={execute} busy={busy}/>}
            {!finished && !!state.roster.length && <PhotosPanel state={state} refreshDraw={refreshDraw}/>}
          </AdminPanel>
        : finished ? <><MatchBoard state={state}/><TeamsBoard state={state} initialStats/></>
        : <>
          <ol className="steps" aria-label="Etapas del sorteo" style={{"--step":stepIndex+1}}>
            {STEPS.map(({ id, label, icon: Icon }, index) => <li className={index < stepIndex || state.done ? "complete" : id === stage ? "active" : ""} key={id}
              aria-current={id === stage && !state.done ? "step" : undefined}>
              <span>{index < stepIndex || state.done ? <Check size={16} /> : <Icon size={16} />}</span>{label}
            </li>)}
          </ol>
          {signedIn && !!state.roster.length && !state.photoScope && <p className="message">Abre Fotografías y habilita esta nómina para generar usuarios.</p>}
          {signedIn && state.preparation && <PreparationPanel key={"preparation-"+state.photoScope} state={state} practice={practice} busy={busy}
            refresh={refreshAll} onAccountsChange={onAccountsChange}/>}
          {signedIn && state.roster.length>0 && <NameCorrections state={state} execute={execute} busy={busy}/>}
          {signedIn && state.photoScope && <AccountsPanel key={"accounts-"+state.photoScope} state={state} refresh={refreshAll} onAccountsChange={onAccountsChange}/>}
          {!live && !!state.roster.length && <PhotosPanel demo={demo} state={state} onPhotos={setPhotos} refreshDraw={refreshDraw} />}
          <DemoPhotos.Provider value={demo ? photos : null}>
          {batch && <QuickDrawShow key={batch.key} state={batch.state} start={batch.start} mode={drawMode} onFinish={finishBatch} onSkip={()=>{
            if (!live && closing) execute({type:"finishBatch"});
            finishBatch();
          }}/>}
          <div id="sorteo" data-preparing={preparingRoster} className={live ? "workspace public-workspace" : "workspace"}>
            <div className="board">
              {closing ? (!batch && <TeamShow state={state} live={live} practice={practice} demo={demo} busy={busy} execute={execute} offset={clockOffset.current}/>) : <>
              <div className="board-meter">
                <BoardHeading total={TOTAL} assigned={visibleState.picks.length} />
                <div className="progress" aria-hidden><i style={{ width: `${visibleState.picks.length / TOTAL * 100}%` }} /></div>
              </div>
              {signedIn && <CopyTeams state={visibleState} practice={practice}/>}
              {!live && (demo || practice || state.confirmed) && stage === "players" && <div className="draw-presentation" role="group" aria-label="Presentación del sorteo">
                {[["packs","Sobres"],["wheel","Ruleta"]].map(([mode,label])=><button key={mode}
                  className={presentation===mode ? "primary":"secondary"}
                  aria-pressed={presentation===mode} disabled={busy || !!batch || wheelRevealing}
                  onClick={()=>{if (presentation!==mode) execute({type:"presentation",mode})}}>{label}</button>)}
              </div>}
              {waitingForKit ? <h2>Equipos listos para las camisetas</h2> : <DrawReveal state={wheelState} event={reveal} drawing={drawing} busy={busy} live={live} onWheelFinish={finishWheel} onDisplay={live?onDisplay:undefined}
                openPack={!live && (demo || practice || state.confirmed) && stage === "players" ? () => execute({ type: "pick" }) : undefined} />}
              {!live && presentation!=="wheel" && (demo || practice || state.confirmed) && stage === "players" &&
                <QuickDrawButtons assigned={state.picks.length} mode={drawMode} busy={busy} execute={execute}/>}
              <TeamsBoard state={visibleState} practice={practice} demo={demo} reveal={drawing || wheelRevealing ? null : reveal} />
              </>}
            </div>
            {!live && <DrawControls closing={closing} practice={practice} state={visibleState} stage={stageOf(visibleState)} demo={demo} busy={busy || wheelRevealing} reviewRoster={reviewRoster} cancelReview={()=>setReviewRoster(null)} execute={execute} upload={upload} reset={() => {
              if (window.confirm("¿Reiniciar el ensayo desde el primer jugador?")) {
                setError("");
                setNotice("");
                setReveal(null);
                saveDemo(makeDraw(DEMO_ROSTER));
              }
            }} />}
          </div>
          </DemoPhotos.Provider>
          <MatchBoard state={state} />
        </>}
    </main>
  </>;
}
