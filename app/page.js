import { headers } from "next/headers";
import { EventHeading } from "./event-title";
import { Radio, UserRound, ShieldCheck, ArrowUpRight, ClipboardList } from "lucide-react";

export default async function Page() {
  const host=(await headers()).get("host") || "";
  const local=!process.env.VERCEL && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  return <main className="gateway"><section>
    <img src="/club.png" alt="Fútbol 2.0 SUD"/>
    <small>FÚTBOL 2.0 SUD · CHILE</small>
    <EventHeading />
    <a href="/en-vivo"><Radio/> Ver sorteo en vivo <ArrowUpRight/></a>
    <a href="/jugador"><UserRound/> Ingresar como jugador <ArrowUpRight/></a>
    <a href="/organizador"><ClipboardList/> Organizador <ArrowUpRight/></a>
    <a href="/administrador"><ShieldCheck/> Administrador <ArrowUpRight/></a>
    {local && <a className="local-demo" href="/demo">Abrir demo local →</a>}
  </section></main>;
}
