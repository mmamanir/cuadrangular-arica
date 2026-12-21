import { useState } from "react";
import { Share2 } from "lucide-react";
import { eventTitle } from "../lib/event";
import { balanceLabel } from "../lib/team-stats";

function renderStats(pair,summary,mode) {
  const canvas=document.createElement("canvas");
  canvas.width=1080;
  canvas.height=420+pair.length*215;
  const c=canvas.getContext("2d");
  function box(color,x,y,w,h) {
    c.fillStyle=color;
    c.fillRect(x,y,w,h);
  }
  function text(value,x,y,size,color="#fff") {
    c.fillStyle=color;
    c.font="bold "+size+"px Arial";
    c.fillText(value,x,y);
  }
  box("#0c1529",0,0,canvas.width,canvas.height);
  box("#caff62",0,0,1080,12);
  text(mode.toUpperCase()+"   /   "+(summary?"REPARTO COMPLETO":"PROVISIONAL"),50,81,27,"#caff62");
  text(eventTitle,50,154,59);
  text("Promedios de cartas",50,255,32);
  ["GRL","ARQ","DEF","MED","DEL","EDAD"].forEach((v,i)=>text(v,398+i*107,255,26,"#adc1de"));
  pair.forEach((t,index)=>{
    const y=285+215*index;
    box("#172741",48,y,985,191);
    box(t.tone,48,y,10,191);
    text(t.name,88,y+84,40,t.tone);
    [t.rating,...t.lines,t.age?.average].forEach((value,i)=>text(value?.toLocaleString("es-CL")??"—",398+i*107,y+84,35));
    box("#344965",88,y+130,900,14);
    box(t.tone,88,y+130,900*(t.rating??0)/100,14);
  });
  const footer=summary?.difference!=null ? "Torneo · "+balanceLabel(summary.difference)+" · Brecha de nivel "+summary.difference.toLocaleString("es-CL")+" pts" : "Atributos estimados de las cartas";
  text(footer,50,canvas.height-53,30,"#caff62");
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(new File([blob],"equipos.png",{type:blob.type})):reject(new Error())));
}

export function ShareStats({pair,summary,practice,demo}) {
  const [message,setMessage]=useState("");
  async function share() {
    setMessage("");
    try {
      const file=await renderStats(pair,summary,demo?"Demo":practice?"Ensayo":"Oficial");
      if (navigator.canShare?.({files:[file]})) {
        try { await navigator.share({files:[file],title:eventTitle}); return; }
        catch(error) { if (error.name==="AbortError") return; }
      }
      const link=document.createElement("a");
      link.href=URL.createObjectURL(file);
      link.download=file.name;
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      setMessage("Adjunta equipos.png en WhatsApp.");
    } catch { setMessage("No se pudo crear la imagen. Intenta de nuevo."); }
  }
  return <div><button className="secondary" onClick={share}><Share2 size={15}/> Compartir imagen</button>
    {message && <small role="status">{message}</small>}</div>;
}
