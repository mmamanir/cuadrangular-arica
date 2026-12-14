"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDownToLine, Check, Radio, Share2, ShieldCheck, Sparkles } from "lucide-react";
import { DEMO_ROSTER } from "../lib/demo-roster";
import { TOTAL, applyCommand, emptyDraw, makeDraw, positionLabel, stageOf, teamName } from "../lib/tournament";
import { DrawControls, STEPS } from "./draw-controls";
import { BoardHeading, Brand, MatchBoard, TeamsBoard } from "./scoreboard";

const DEMO_KEY = "arica:demo:v1";
const defaultDemo = makeDraw(DEMO_ROSTER);

function randomIndex(size) {
  const limit = 2 ** 32 - (2 ** 32 % size);
  const value = new Uint32Array(1);
  do { crypto.getRandomValues(value); } while (value[0] >= limit);
  return value[0] % size;
}

function Login({ onLogin, busy }) {
  return <section className="login control-panel" aria-labelledby="login-title">
    <div className="panel-header"><span><ShieldCheck size={19} /></span><div><small>Sorteo real</small><h2 id="login-title">Acceso del organizador</h2></div></div>
    <form onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      onLogin(form.get("email"), form.get("password"));
    }}>
      <label htmlFor="email">Correo</label>
      <input id="email" name="email" type="email" autoComplete="username" required />
      <label htmlFor="password">Contraseña</label>
      <input id="password" name="password" type="password" autoComplete="current-password" required />
      <button className="primary" disabled={busy}>Entrar al sorteo</button>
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

const privateUrl = "/api/tournament?organizer=1";

export function TournamentApp({ mode }) {
  const demo = mode === "demo";
  const live = mode === "live";
  const [state, setState] = useState(demo ? defaultDemo : emptyDraw);
  const [revision, setRevision] = useState(0);
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [connected, setConnected] = useState(false);
  const inFlight = useRef(false);
  const stage = stageOf(state);
  const stepIndex = STEPS.findIndex((step) => step.id === stage);
  const latest = state.picks.at(-1);

  function update(data) {
    setState(data.state);
    setRevision(data.revision);
  }

  useEffect(() => {
    if (demo) {
      try {
        const saved = JSON.parse(localStorage.getItem(DEMO_KEY));
        if (saved?.roster?.length === TOTAL && Array.isArray(saved.history)) setState(saved);
      } catch {}
      setReady(true);
      return;
    }
    let active = true;
    let refreshing = false;
    async function refresh() {
      if (refreshing) return;
      refreshing = true;
      try {
        const data = await request(live ? "/api/tournament" : privateUrl);
        if (!active) return;
        setState(data.state);
        setRevision(data.revision);
        if (live) {
          setConnected(true);
          setError("");
        } else setSignedIn(true);
      } catch (problem) {
        if (!active) return;
        if (live) setConnected(false);
        if (problem.status !== 401) setError(live ? "Sin conexión con el tablero. Reintentando…" : problem.message);
      } finally {
        refreshing = false;
        if (active) setReady(true);
      }
    }
    refresh();
    const timer = live ? setInterval(refresh, 3500) : undefined;
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [demo, live]);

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
      if (problem.status === 401) setSignedIn(false);
      setError(problem.message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function execute(command) {
    if (demo) {
      setError("");
      setNotice("");
      try { saveDemo(applyCommand(state, command, randomIndex)); }
      catch (problem) { setError(problem.message); }
      return;
    }
    perform(async () => {
      update(await request("/api/tournament", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command, revision }),
      }));
    }, "Cambios guardados");
  }

  function upload(file) {
    perform(async () => {
      const body = new FormData();
      body.set("file", file);
      body.set("revision", String(revision));
      update(await request("/api/tournament", { method: "POST", body }));
    }, "Nómina cargada");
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
          throw new Error("El correo o la contraseña son incorrectos.");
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
      setState(emptyDraw());
    });
  }

  async function share() {
    const url = new URL("/en-vivo", window.location.href).href;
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
        <Link href="/" aria-label="Fútbol Arica, inicio"><Brand /></Link>
        <nav aria-label="Modos del torneo">
          <Link href="/" aria-current={demo ? "page" : undefined}>Demo</Link>
          <Link href="/organizador" aria-current={mode === "organizer" ? "page" : undefined}>Sorteo real</Link>
          <Link href="/en-vivo" aria-current={live ? "page" : undefined}><Radio size={15} /> En vivo</Link>
        </nav>
      </div>
    </header>
    <main className="shell">
      <section className="hero">
        <div className="hero-field" aria-hidden><i /><b /></div>
        <div className="hero-content">
          <span className={`mode-tag ${live && connected ? "on-air" : ""}`}>
            {demo ? <Sparkles size={14} /> : <Radio size={14} />}
            {demo ? "Modo demo" : live ? connected ? "Tablero en vivo" : "Tablero público" : "Sorteo real"}
          </span>
          <h1>Cuadrangular <em>Arica</em></h1>
          <p>{demo ? "Ensaya el sorteo con 44 jugadores ficticios." : live ? "Sigue el sorteo, los cruces y los resultados." : "Carga tu nómina y organiza el sorteo del torneo."}</p>
        </div>
        <div className="hero-actions">
          {demo ? <a className="hero-link" href="/demo-jugadores.xlsx" download><ArrowDownToLine size={17} /> Excel de ejemplo</a>
            : <button className="hero-link" onClick={share}><Share2 size={17} /> Compartir tablero</button>}
          {signedIn && <button className="hero-link" disabled={busy} onClick={logout}>Cerrar sesión</button>}
        </div>
      </section>

      {error && <div role="alert" className="message error">{error}</div>}
      {notice && <div role="status" className="message"><Check size={16} /> {notice}</div>}

      {!ready ? <p role="status" className="loading">Cargando torneo…</p>
        : !demo && !live && !signedIn ? <Login onLogin={login} busy={busy} />
        : <>
          <ol className="steps" aria-label="Etapas del sorteo">
            {STEPS.map(({ id, label, icon: Icon }, index) => <li className={index < stepIndex || state.done ? "complete" : id === stage ? "active" : ""} key={id}
              aria-current={id === stage && !state.done ? "step" : undefined}>
              <span>{index < stepIndex || state.done ? <Check size={16} /> : <Icon size={16} />}</span>{label}
            </li>)}
          </ol>
          <div className={live ? "workspace public-workspace" : "workspace"}>
            <div className="board">
              <BoardHeading total={TOTAL} assigned={state.picks.length} />
              <div className="progress" aria-hidden><i style={{ width: `${state.picks.length / TOTAL * 100}%` }} /></div>
              {latest && <p className="latest" role="status"><span>Último jugador</span> <strong>{latest.name}</strong> · {positionLabel(latest.position)} · {teamName(state, latest.team)}</p>}
              <TeamsBoard state={state} />
            </div>
            {!live && <DrawControls state={state} stage={stage} demo={demo} busy={busy} execute={execute} upload={upload} reset={() => {
              if (window.confirm("¿Reiniciar el ensayo desde el primer jugador?")) {
                setError("");
                setNotice("");
                saveDemo(makeDraw(DEMO_ROSTER));
              }
            }} />}
          </div>
          <MatchBoard state={state} />
        </>}
    </main>
  </>;
}
