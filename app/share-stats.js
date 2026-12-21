import { useState } from "react";
import { Share2 } from "lucide-react";
import { eventTitle } from "../lib/event";
import { balanceLabel } from "../lib/team-stats";
import {poster,lime,pngFile,downloadFile} from "./poster";

async function renderStats(pair,summary,mode,title) {
  const {canvas,box,text}=await poster(420+pair.length*215,title);
  text(mode.toUpperCase()+"   /   "+(summary?"REPARTO COMPLETO":"PROVISIONAL"),540,185,30,lime,946,"body");
  text("MEDIAS DE CARTAS",214,258,39);
  ["GRL","ARQ","DEF","MED","DEL","EDAD"].forEach((v,i)=>text(v,435+i*107,258,32,"#d6e3f3"));
  pair.forEach((t,index)=>{
    const y=285+215*index;
    box("#122137f5",48,y,985,191);
    box(t.tone,48,y,10,191);
    text(t.name.toUpperCase(),222,y+87,48,t.tone,280);
    [t.rating,...t.lines,t.age?.average].forEach((value,i)=>text(value?.toLocaleString("es-CL")??"—",435+i*107,y+86,44,"white",95));
    box("#344965",88,y+130,900,14);
    box(t.tone,88,y+130,900*(t.rating??0)/100,14);
  });
  const footer=summary?.difference!=null ? "Torneo · "+balanceLabel(summary.difference)+" · Brecha de nivel "+summary.difference.toLocaleString("es-CL")+" pts" : "Atributos estimados de las cartas";
  text(footer,540,canvas.height-53,30,lime,952,"body");
  return pngFile(canvas,"equipos");
}

export function ShareStats({title=eventTitle,pair,summary,practice,demo}) {
  const [message,setMessage]=useState("");
  async function share() {
    setMessage("");
    try {
      const file=await renderStats(pair,summary,demo?"Demo":practice?"Ensayo":"Oficial",title);
      if (navigator.canShare?.({files:[file]})) {
        try { await navigator.share({files:[file],title}); return; }
        catch(error) { if (error.name==="AbortError") return; }
      }
      downloadFile(file);
      setMessage("Adjunta equipos.png en WhatsApp.");
    } catch { setMessage("No se pudo crear la imagen. Intenta de nuevo."); }
  }
  return <div><button className="secondary" onClick={share}><Share2 size={15}/> Compartir imagen</button>
    {message && <small role="status">{message}</small>}</div>;
}
