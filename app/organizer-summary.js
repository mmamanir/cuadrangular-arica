import { useEffect,useState } from "react";
import { ClipboardList,Copy,MessageCircle,RefreshCw } from "lucide-react";
import { positionLabel } from "../lib/tournament";
import { preparationLists,teamMessage } from "../lib/organizer-summary";
import { invitation,playerAccessUrl,players } from "./accounts-panel";

const labels={
  roster:"En nómina",accounts:"Con usuario",
  entered:"Ya ingresaron",awaitingLogin:"Esperan primer ingreso",photos:"Fotos ingresadas"
};

export function PreparationPanel({state,practice,busy,refresh,onAccountsChange}) {
  const [selected,select]=useState(null);
  const [contact,setContact]=useState(null);
  const [working,setWorking]=useState(false);
  const [refreshing,setRefreshing]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    if (!contact) return;
    const timer=setTimeout(()=>setContact(null),90000);
    return ()=>clearTimeout(timer);
  },[contact]);
  const lists=preparationLists(state);
  const accounts=new Set(lists.accounts.map(p=>p.id));
  const disabled=busy || working;
  const rosterStatus=!state.roster.length?"Por cargar":practice?"Cargada":state.confirmed?"Confirmada":"Por confirmar";
  async function run(action) {
    setWorking(true);setError("");setContact(null);
    try {await action()} catch(e) {setError(e.message)} finally {setWorking(false)}
  }
  return <section className="photo-panel preparation" aria-label="Pendientes del sorteo">
    <div className="prep-heading"><div><h2><ClipboardList size={20}/> Pendientes</h2>
      <small>Nómina · {rosterStatus}</small></div><button className="primary" disabled={disabled} onClick={()=>run(async()=>{
        setRefreshing(true);
        try {await refresh()} finally {setRefreshing(false)}
      })}><RefreshCw className={refreshing?"refresh-spin":""} size={18}/>{refreshing?"Actualizando…":"Actualizar todo"}</button></div>
    <p>Actualiza la nómina, los accesos, las fotos y los resultados.</p>
    <div className="prep-counts">{Object.entries(labels).map(([key,label])=>
      <button type="button" key={key} aria-pressed={selected===key} aria-controls="prep-list" disabled={working}
        onClick={()=>{select(selected===key?null:key);setContact(null);setError("")}}>
        <strong>{lists[key].length}</strong> <span>{label}</span>
        <i aria-hidden="true" style={{width:(100*lists[key].length/(state.roster.length||1))+"%"}}/>
      </button>)}</div>
    {error && <p role="alert">{error}</p>}
    <div id="prep-list">{selected && <>
      <h3>{labels[selected]}</h3>
      {!lists[selected].length && <p>No hay jugadores en esta lista.</p>}
      {lists[selected].some(p=>!accounts.has(p.id)) && state.photoScope &&
        <button className="secondary" disabled={disabled} onClick={()=>run(async()=>{
          const result=await players({scope:state.photoScope,action:"generate"});
          onAccountsChange(result.accounts);
        })}>Generar los {lists.missingAccounts.length} usuarios faltantes</button>}
      <ul className="photo-list">{lists[selected].map(person=><li key={person.id} className="photo-row">
        <div><strong>{person.name}</strong><small>Ficha {person.id} · {positionLabel(person.position)}</small></div>
        {accounts.has(person.id) && (contact?.id===person.id ?
          <a className="primary" target="_blank" rel="noopener noreferrer" href={contact.href}>Abrir WhatsApp</a> :
          <button className="secondary" disabled={disabled} onClick={()=>run(async()=>{
            const url=await playerAccessUrl(state.photoScope,person.id);
            setContact({id:person.id,href:"https://wa.me/?text="+encodeURIComponent(invitation(person,url,state.event?.title))});
          })}><MessageCircle size={15}/> WhatsApp</button>)}
      </li>)}</ul>
    </>}</div>
  </section>;
}

export function CopyTeams({state,practice}) {
  const [copied,setCopied]=useState("");
  const [manual,setManual]=useState(false);
  const text=teamMessage(state,practice);
  async function copy() {
    try {await navigator.clipboard.writeText(text);setCopied(text);setManual(false)}
    catch {setManual(true);setCopied("")}
  }
  return <div className="copy-teams">
    <button className="secondary" disabled={!state.picks.length} onClick={copy}><Copy size={16}/> Copiar equipos para WhatsApp</button>
    {copied===text && <p role="status">Equipos copiados. Pega el mensaje en WhatsApp.</p>}
    {manual && <label>Selecciona y copia el mensaje<textarea readOnly value={text} onFocus={e=>e.target.select()} rows={6}/></label>}
  </div>;
}
