import { TournamentApp } from "../../tournament-app";
import { archives,currentEvent } from "../../../lib/events";
import { loadTournament } from "../../../lib/database";
import { notFound } from "next/navigation";

async function findEvent(params) {
  const {id}=await params;
  const {state}=await loadTournament();
  const active=currentEvent(state);
  return active.id===id ? active : archives(state).find(row=>row.event.id===id)?.event;
}
export async function generateMetadata({params}) {
  const event=await findEvent(params);
  return {title:event?.title,description:event?.description || "Equipos, tarjetas y resultados del torneo",robots:{index:false}};
}
export default async function Page({params}) {
  const event=await findEvent(params);
  if(!event) notFound();
  return <TournamentApp key={event.id} eventId={event.id} mode="live"/>;
}
