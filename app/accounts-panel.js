import { useEffect, useState } from "react";
import { Copy, Eye, EyeOff, MessageCircle, UsersRound } from "lucide-react";
import { playerUrl } from "../lib/player-mode";
import { eventTitle } from "../lib/event";

export async function players(data,admin=false) {
  const response=await fetch(playerUrl("/api/players"+(admin?"?admin=1":"")),data?{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)
  }:{cache:"no-store"});
  const body=await response.json();
  if(!response.ok) throw Object.assign(Error(body.error),{status:response.status});
  return body;
}

export async function playerAccessUrl(scope,player) {
  const {link}=await players({action:"invite",scope,player});
  return location.origin+playerUrl("/jugador#acceso="+link);
}

export function invitation(person,url){
  return ["⚽ "+eventTitle,"Hola, "+person.name+". Abre este enlace para subir tu foto y ver tu carta sin escribir tu clave.",
    url,"El enlace es personal y dura 7 días. No lo reenvíes."].join("\n");
}

export function AccountsPanel({state,onAccountsChange}) {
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
  },[scope,open,state.preparation]);
  useEffect(()=>{
    if (!detail) return;
    const timer=setTimeout(()=>setDetail(null),90000);
    return ()=>clearTimeout(timer);
  },[detail]);
  async function show(person) {
    setDetail(null);setBusy(true);setMessage("");
    try {
      const code=(await players({action:"reveal",scope,player:person.id})).password;
      setDetail({id:person.id,code});
    } catch(e) {setMessage(e.message)}
    finally {setBusy(false)}
  }
  async function share(person,copy=false) {
    setBusy(true);setMessage("");
    try {
      let url=detail?.id===person.id && detail.url;
      if(!url) {
        url=await playerAccessUrl(scope,person.id);
      }
      let status="";
      if(copy) {
        try {
          await navigator.clipboard.writeText(url);
          status="Enlace copiado para "+person.name+".";
        } catch {
          status="Selecciona y copia el enlace de abajo.";
        }
      }
      setDetail({id:person.id,url,status});
    } catch(e) {setMessage(e.message)}
    finally {setBusy(false)}
  }
  async function create(player) {
    if(player && !confirm("¿Renovar el acceso de "+player.name+"? Sus enlaces de acceso y claves anteriores dejarán de funcionar y se cerrará su sesión.")) return;
    setBusy(true);setMessage("");setDetail(null);
    try{
      const result=await players({scope,action:player?"reset":"generate",player:player?.id});
      setAccounts(result.accounts);
      onAccountsChange(result.accounts);
      if(player) {
        const code=(await players({action:"reveal",scope,player:player.id})).password;
        setDetail({id:player.id,code});
      }
      setMessage(player?"Clave renovada para "+player.name+".":result.count+" cuentas nuevas.");
    } catch(e){setMessage(e.message)}
    finally{setBusy(false)}
  }
  return <section className="photo-panel accounts">
    <button className="photo-heading" aria-expanded={open} disabled={busy} onClick={()=>{setOpen(!open);setDetail(null);setMessage("")}}>
      <UsersRound size={18}/> Usuarios <span>{accounts.length} / {state.roster.length} creados · {accounts.filter(a=>a.accessed).length} con ingreso</span><b>{open?"−":"+"}</b>
    </button>
    {open && <div className="photo-body">
      <p>WhatsApp prepara un mensaje privado. Copiar acceso copia solo el enlace. Cada enlace inicia sesión directamente durante 7 días. Renovar clave invalida los enlaces anteriores.</p>
      <div className="photo-actions">
        {accounts.length<state.roster.length && <button disabled={busy} className="primary" onClick={()=>create()}>{busy?"Generando…":"Generar usuarios"}</button>}
        <input type="search" aria-label="Buscar usuario" placeholder="Buscar nombre o usuario" value={filter} onChange={e=>{setFilter(e.target.value);setDetail(null)}}/>
      </div>
      {message && <p role="status">{message}</p>}
      <div className="photo-list">{accounts.map(account=>{
        const person=state.roster.find(p=>p.id===account.player);
        if(!person || !(person.name+" "+account.username).toLowerCase().includes(filter.toLowerCase())) return null;
        const visible=detail?.id===person.id;
        const showingCode=visible && !!detail.code;
        return <div key={person.id} className="photo-row">
          <div className="account-name"><strong>{person.name}</strong>
            <small>{account.username} · {account.accessed?"Ingresó":"Sin ingreso"}</small></div>
          <div className="account-buttons">
            <button className="primary" disabled={busy} onClick={()=>share(person)}><MessageCircle size={15}/>WhatsApp</button>
            <button className="secondary" disabled={busy} onClick={()=>share(person,true)}><Copy size={15}/>Copiar acceso</button>
            <button className="secondary" disabled={busy} onClick={()=>showingCode ? setDetail(null) : show(person)}>
              {showingCode?<EyeOff size={15}/>:<Eye size={15}/>}{showingCode?"Ocultar":"Ver clave"}</button>
            <button className="secondary" disabled={busy} onClick={()=>create(person)}>Renovar clave</button>
          </div>
          {visible && <div className="account-access">
            {showingCode ? <div className="credential-fields">
              <div><span>Usuario</span> <code className="access-user">{account.username}</code></div>
              <div><span>Clave</span> <code className="access-code">{detail.code}</code></div>
            </div> : <>
              {detail.status && <p role="status">{detail.status}</p>}
              <input className="access-link" aria-label={"Enlace de acceso de "+person.name} readOnly value={detail.url} onFocus={e=>e.target.select()}/>
              <p>Comparte este enlace solo con <strong>{person.name}</strong>.
                {["localhost","127.0.0.1","[::1]"].includes(location.hostname) && " El enlace local solo funciona en este equipo."}</p>
              <div className="photo-actions">
                <button className="primary" onClick={()=>window.open("https://wa.me/?text="+encodeURIComponent(invitation(person,detail.url)),"_blank","noopener,noreferrer")}>
                  Abrir WhatsApp</button>
                <button className="secondary" onClick={()=>setDetail(null)}>Ocultar</button>
              </div>
            </>}
          </div>}
        </div>;
      })}</div>
    </div>}
  </section>;
}
