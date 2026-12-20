import { useEffect, useState } from "react";
import { Eye, EyeOff, MessageCircle, UsersRound } from "lucide-react";
import { eventTitle } from "../lib/event";

export async function players(data,admin=false) {
  const response=await fetch("/api/players"+(admin?"?admin=1":""),data?{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)
  }:{cache:"no-store"});
  const body=await response.json();
  if(!response.ok) throw Object.assign(Error(body.error),{status:response.status});
  return body;
}

export function AccountsPanel({state}) {
  const [accounts,setAccounts]=useState([]);
  const [detail,setDetail]=useState(null);
  const [filter,setFilter]=useState("");
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const scope=state.photoScope;
  useEffect(()=>{
    let active=true;
    players(null,true).then(data=>{if(active && data.scope===scope)setAccounts(data.accounts);})
      .catch(e=>{if(active)setMessage(e.message)});
    return ()=>{active=false};
  },[scope,open]);
  useEffect(()=>{
    if (!detail) return;
    const timer=setTimeout(()=>setDetail(null),90000);
    return ()=>clearTimeout(timer);
  },[detail]);
  async function show(person,sharing=false) {
    setDetail(null);setBusy(true);setMessage("");
    try {
      const code=(await players({action:"reveal",scope,player:person.id})).password;
      setDetail({id:person.id,code,sharing});
    } catch(e) {setMessage(e.message)}
    finally {setBusy(false)}
  }
  async function create(player) {
    if(player && !confirm("¿Renovar el acceso de "+player.name+"? Todas sus claves anteriores dejarán de funcionar y se cerrará su sesión.")) return;
    setBusy(true);setMessage("");setDetail(null);
    try{
      const result=await players({scope,action:player?"reset":"generate",player:player?.id});
      setAccounts(result.accounts);
      if(player) {
        const code=(await players({action:"reveal",scope,player:player.id})).password;
        setDetail({id:player.id,code,sharing:false});
      }
      setMessage(player?"Clave renovada para "+player.name+".":result.count+" cuentas nuevas.");
    } catch(e){setMessage(e.message)}
    finally{setBusy(false)}
  }
  function invitation(person,username,code){
    return ["⚽ "+eventTitle,"Hola, "+person.name+". Entra para subir tu foto y ver tu carta.",
      "Usuario: "+username, "Clave: "+code,
      location.origin+"/jugador","No reenvíes estos datos."].join("\n");
  }
  return <section className="photo-panel accounts">
    <button className="photo-heading" aria-expanded={open} disabled={busy} onClick={()=>{setOpen(!open);setDetail(null);setMessage("")}}>
      <UsersRound size={18}/> Usuarios <span>{accounts.length} / {state.roster.length} creados · {accounts.filter(a=>a.accessed).length} con ingreso</span><b>{open?"−":"+"}</b>
    </button>
    {open && <div className="photo-body">
      <p>Ver clave muestra el acceso del jugador. En cuentas antiguas se genera una clave adicional la primera vez. Renovar clave invalida las anteriores.</p>
      <div className="photo-actions">
        {accounts.length<state.roster.length && <button disabled={busy} className="primary" onClick={()=>create()}>{busy?"Generando…":"Generar usuarios"}</button>}
        <input type="search" aria-label="Buscar usuario" placeholder="Buscar nombre o usuario" value={filter} onChange={e=>{setFilter(e.target.value);setDetail(null)}}/>
      </div>
      {message && <p role="status">{message}</p>}
      <div className="photo-list">{accounts.map(account=>{
        const person=state.roster.find(p=>p.id===account.player);
        if(!person || !(person.name+" "+account.username).toLowerCase().includes(filter.toLowerCase())) return null;
        const visible=detail?.id===person.id;
        const text=visible ? invitation(person,account.username,detail.code) : "";
        const sharing=visible && detail.sharing;
        return <div key={person.id} className="photo-row">
          <div className="account-name"><strong>{person.name}</strong>
            <small>{account.username} · {account.accessed?"Ingresó":"Sin ingreso"}</small></div>
          <div className="account-buttons">
            <button className="secondary" disabled={busy} onClick={()=>visible ? setDetail(null) : show(person)}>
              {visible?<EyeOff size={15}/>:<Eye size={15}/>}{visible?"Ocultar":"Ver clave"}</button>
            <button className="primary" disabled={busy} onClick={()=>show(person,true)}><MessageCircle size={15}/>WhatsApp</button>
            <button className="secondary" disabled={busy} onClick={()=>create(person)}>Renovar clave</button>
          </div>
          {visible && <div className="account-access">
            <div className="credential-fields">
              <div><span>Usuario</span> <code className="access-user">{account.username}</code></div>
              <div><span>Clave</span> <code className="access-code">{detail.code}</code></div>
            </div>
            {sharing && <p>Selecciona el chat privado de <strong>{person.name}</strong> en WhatsApp. {location.hostname==="localhost" && "El enlace local solo funciona en este equipo."}</p>}
            <div className="photo-actions">
              <button className="secondary" onClick={async()=>{
                try{await navigator.clipboard.writeText(text);setMessage("Datos copiados para "+person.name+".");}
                catch{setMessage("El navegador no permitió copiar los datos.");}
              }}>Copiar acceso</button>
              {sharing && <button className="primary" onClick={()=>window.open("https://wa.me/?text="+encodeURIComponent(text),"_blank","noopener,noreferrer")}>
                Abrir WhatsApp</button>}
            </div>
          </div>}
        </div>;
      })}</div>
    </div>}
  </section>;
}
