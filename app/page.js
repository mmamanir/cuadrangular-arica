import {loadTournament} from "../lib/database";
import {currentEvent,eventPath} from "../lib/events";
import { headers } from "next/headers";
import { EventHeading } from "./event-title";
import { Radio, UserRound, ArrowUpRight, ClipboardList,ChevronRight,Trophy } from "lucide-react";
import { eventTitle } from "../lib/event";
import "./gateway.css";

export default async function Page() {
  const host=(await headers()).get("host") || "";
  const local=!process.env.VERCEL && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const state=await loadTournament().then(data=>data.state).catch(()=>null);
  const event=state && currentEvent(state);
  return <main className="gateway">
    <header>
      <img src="/club.webp" width="62" height="62" alt=""/>
      <strong>Fútbol 2.0 SUD</strong>
      <span>Arica, Chile <i className="chile" aria-hidden="true">★</i></span>
    </header>
    <section>
      <div className="cup-art" aria-hidden="true"><img src="/copa-arica.webp" fetchPriority="high" alt=""/></div>
      <div className="gateway-copy">
        <small>{event?.date ? event.date.split("-").reverse().join(" / ") : "Torneo de fútbol"} {event?.place && " · "+event.place}</small>
        {event && event.title!==eventTitle ? <h1 className="custom-title">{event.title}</h1> : <EventHeading />}
        <div className="gateway-links">
          <a href={eventPath(event)}>{state?.done?<Trophy/>:<Radio/>} {state?.done?"Ver resultados y tarjetas":"Ver sorteo en vivo"} <ArrowUpRight/></a>
          <a href="/jugador"><UserRound/> Ingresar como jugador <ChevronRight/></a>
          <a href="/organizador"><ClipboardList/> Organizador <ChevronRight/></a>
        </div>
        {local && <a className="local-demo" href="/demo">Abrir demo local →</a>}
      </div>
    </section>
  </main>;
}
