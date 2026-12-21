import {useContext,useState} from "react";
import {DemoPhotos} from "./player-card";
import {Download} from "lucide-react";
import {cardLines} from "../lib/player-card";
import {CARD,cardLettering,photoOf} from "./card-design";
import {teamName,fixtureTeams,COLORS} from "../lib/tournament";
import {standings} from "../lib/events";
import {eventTitle} from "../lib/event";
import {poster,artwork,pngFile,downloadFile,gold,lime} from "./poster";

async function portraitSource(player,demo) {
  const src=photoOf(player,demo);
  if (src) {
    try {return {photo:await artwork(src)}} catch { /* A removed photo uses the same fallback as the live card. */ }
  }
  return {silhouette:await artwork(CARD.silhouette)};
}

function paintFace(c,{photo,silhouette}) {
  const {x,y,size}=CARD.face;
  c.save();
  if (silhouette) {
    c.globalCompositeOperation="multiply";
    c.drawImage(silhouette,x,y,size,size);
  } else {
    const layer=document.createElement("canvas");
    layer.width=layer.height=photo.naturalWidth;
    const face=layer.getContext("2d");
    const side=layer.width;
    face.drawImage(photo,0,0,side,side);
    face.globalCompositeOperation="destination-in";
    face.translate(side*.5,side*.57);
    face.scale(.52,.60);
    const mask=face.createRadialGradient(0,0,side*.65,0,0,side*.95);
    mask.addColorStop(0,"#000");
    mask.addColorStop(1,"#0000");
    face.fillStyle=mask;
    face.fillRect(-side,-side,2*side,2*side);
    c.drawImage(layer,x,y,size,size);
  }
  c.restore();
}

async function playerImage(state,p,demo) {
  const [sheet,foil,portrait]=await Promise.all([
    poster(1440,state.event?.title || eventTitle),
    artwork(CARD.foil),portraitSource(p,demo),
    document.fonts.load('600 76px "'+CARD.font+'"'),
    document.fonts.load('360 57px "'+CARD.font+'"')
  ]);
  const {canvas,c,text,club}=sheet;
  const {numbers,words}=cardLettering(p);
  const scale=1160/CARD.height;
  c.save();
  c.translate((canvas.width-CARD.width*scale)/2,156);
  c.scale(scale,scale);
  c.drawImage(foil,0,0,CARD.width,CARD.height);
  paintFace(c,portrait);
  c.drawImage(club,CARD.club.x,CARD.club.y,CARD.club.size,CARD.club.size);
  c.fillStyle=CARD.color;
  for (const {path,x,y,sx,sy} of numbers) {
    c.save();
    c.translate(x,y);
    c.scale(sx,sy);
    c.fill(new Path2D(path),"evenodd");
    c.restore();
  }
  for (const {text:value,x,y,size,width,weight} of words) {
    c.save();
    c.font=weight+' '+size+'px "'+CARD.font+'"';
    c.textAlign="center";
    c.translate(x,y);
    c.scale(width/c.measureText(value).width,1);
    c.fillText(value,0,0);
    c.restore();
  }
  c.restore();
  text(teamName(state,p.team).toUpperCase(),540,1398,76,lime,946,"italic");
  return canvas;
}

async function resultImage(state,champion,demo) {
  const sheet=await poster(1350,state.event?.title || eventTitle);
  const {canvas,c,text,box}=sheet;
  const rows=standings(state), team=rows[0].team;
  const name=id=>teamName(state,id);
  const cup=await artwork("/copa-arica.webp");
  c.drawImage(cup,91,146,162,243);
  text(champion?"PLANTEL CAMPEÓN":"CLASIFICACIÓN FINAL",638,229,43,gold,700,"body");
  text(name(team).toUpperCase(),638,338,114,"#fff",710,"italic");
  if (champion) {
    const players=state.picks.filter(p=>p.team===team);
    await Promise.all(players.map(async(p,i)=>{
      const count=Math.min(4,players.length-Math.floor(i/4)*4);
      const x=540+(i%4-(count-1)/2)*248, y=435+Math.floor(i/4)*244;
      const image=await portraitSource(p,demo);
      c.save();
      c.beginPath();
      c.arc(x,y+80,80,0,Math.PI*2);
      c.clip();
      box(gold,x-80,y,160,160);
      c.drawImage(image.photo || image.silhouette,x-80,y,160,160);
      c.restore();
      text(cardLines(p).join(" ").toUpperCase(),x,y+206,32,"#fff",231);
    }));
  } else {
    text("EQUIPO",254,476,32,"#cee0f2",400,"body");
    ["PJ","GF","GC","DG"].forEach((s,i)=>text(s,552+i*135,476,32,"#cee0f2",100,"body"));
    rows.forEach((r,i)=>{
      const y=506+i*137;
      box(i?"#101f32ee":"#3e321bfa",50,y,980,123);
      box(COLORS.find(color=>color.id===state.colors[r.team])?.hex || gold,50,y,10,123);
      text((i+1)+"º",116,y+83,54,i?"#c5d4e6":gold,65);
      text(name(r.team).toUpperCase(),304,y+83,52,i?"white":gold,289);
      [r.played,r.goals,r.against,r.goals-r.against].forEach((v,j)=>text(v,552+j*135,y+83,54,"white",112));
    });
    const info=[state.event?.date?.split("-").reverse().join("/"),state.event?.place].filter(Boolean).join("  ·  ");
    if(info) text(info,540,1118,30,"white",940,"body");
  }
  const final=state.matches[3];
  const [a,b]=fixtureTeams(state,3);
  box("#ffffff40",50,1160,980,2);
  text(final.home===final.away?"FINAL  ·  VICTORIA EN DESEMPATE":"FINAL",540,1215,30,gold,960,"body");
  text(name(a).toUpperCase(),232,1296,49,"white",365);
  text(final.home+" – "+final.away,540,1302,77,lime,216);
  text(name(b).toUpperCase(),848,1296,49,"white",365);
  return canvas;
}

export function DownloadImage({state,player,champion=false}) {
  const demo=useContext(DemoPhotos);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const label=player?"tarjeta":champion?"campeón":"resumen";
  async function save(){
    setBusy(true);setError(false);
    try {
      const canvas=player?await playerImage(state,player,demo):await resultImage(state,champion,demo);
      downloadFile(await pngFile(canvas,label+(player?"-"+player.id:"")));
    } catch {setError(true)} finally {setBusy(false)}
  }
  return <div><button className="secondary" disabled={busy} onClick={save}><Download size={16}/>{busy?"Preparando…":"Descargar "+label}</button>
    {error && <p role="alert">No se pudo cargar la imagen. Actualiza e inténtalo otra vez.</p>}</div>;
}
