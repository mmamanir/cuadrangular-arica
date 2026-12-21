import { useRef, useState } from "react";
import { BarChart3, ChevronRight, GitCompareArrows, LayoutGrid, Trophy } from "lucide-react";
import { COLORS, POSITIONS, TEAM_IDS, TOTAL, teamName } from "../lib/tournament";
import { balanceLabel, cardSummary, finalSummary } from "../lib/team-stats";
import { PlayerCard } from "./player-card";
import { ShareStats } from "./share-stats";
import "./team-analysis.css";

const lines=["Portería","Defensa","Mediocampo","Ataque"];
const kitInk={negro:"#cad1dd",rojo:"#ff8791",azul:"#88baff",verde:"#6ce7aa"};
const palette=["#7ce5ff","#ffcb72","#b5a0ff","#f692c5"];
const fmt=n=>n==null ? "—" : n.toLocaleString("es-CL",{maximumFractionDigits:1});
const styleFor=t=>({"--tone":t.tone});
function Bar({value}) {
  return <span className="ta-track"><i style={{width:(value??0)+"%"}}/></span>;
}

function TeamSelect({teams,team,set,other,label}) {
  return <select aria-label={label} style={styleFor(team)} value={team.id} onChange={e=>set(Number(e.target.value))}>
    {teams.map(t=><option key={t.id} value={t.id} disabled={t===other}>{t.name}</option>)}
  </select>;
}

function Radar({teams}) {
  const axes=teams.find(t=>t.skills)?.skills;
  if (!axes) return <p>El radar se activa con el primer jugador de campo.</p>;
  function point(i,r) {
    const angle=i*Math.PI/3;
    return [170+Math.sin(angle)*r,139-Math.cos(angle)*r];
  }
  const polygon=skills=>axes.map((_,i)=>point(i,typeof skills==="number"?skills:skills[i].value).join(",")).join(" ");
  return <div className="ta-radar">
    <svg viewBox="0 0 340 276" role="img" aria-label="Atributos estimados de jugadores de campo">
      {[20,40,60,80,100].map(r=><polygon key={r} points={polygon(r)} fill="#85aaff06" stroke="#415776"/>)}
      {axes.map(({label},i)=>{
        const [x,y]=point(i,100), [tx,ty]=point(i,124);
        return <g key={label}><line x1="170" y1="139" x2={x} y2={y} stroke="#415776"/>
          <text x={tx} y={ty+4} textAnchor="middle" fill="currentColor" fontSize="13">{label}</text></g>;
      })}
      {teams.map(t=>t.skills && <g key={t.id} className="ta-polygon" fill={t.tone}>
        <polygon points={polygon(t.skills)} fillOpacity=".19" stroke={t.tone} strokeWidth="2"/>
        {t.skills.map(({value,label},i)=><circle key={label} cx={point(i,value)[0]} cy={point(i,value)[1]} r="3"/>)}
      </g>)}
    </svg>
    <small>Promedios estimados de las cartas de campo. Los arqueros tienen otros atributos.</small>
    <details><summary>Ver valores del radar</summary>
      {axes.map(({label},i)=><div key={label}>{label}{teams.map(t=><span key={t.id} style={{color:t.tone}}>{t.name} · {fmt(t.skills?.[i].value)}</span>)}</div>)}
    </details>
  </div>;
}

function Highlights({teams,summary}) {
  function best(get,fn=Math.max) {
    const values=teams.map(get);
    if (values.some(v=>v==null)) return null;
    const leaders=teams.filter(t=>get(t)===fn(...values));
    return leaders.length===teams.length ? "Empate general" : leaders.map(t=>t.name).join(" · ");
  }
  const items=lines.map((line,i)=>[line+(i<2?" mejor valorada":" mejor valorado"),best(t=>t.lines[i])]);
  items.push(["Menor edad media",best(t=>t.age?.average,Math.min)],["Mayor edad media",best(t=>t.age?.average)],
    ["Niveles más parejos",teams.filter(t=>summary.balanced?.includes(t.id)).map(t=>t.name).join(" · ")]);
  return <><h3><Trophy size={18}/> Destacados del sorteo</h3>
    <div className="ta-awards">{items.map(([label,value])=>value && <div key={label}><small>{label}</small><b>{value}</b></div>)}</div>
  </>;
}

function Overview({teams,summary,open}) {
  return <>
    {summary?.difference!=null && <div className="ta-balance">
      <strong>{fmt(summary.difference)} <small>pts</small></strong>
      <div><h3>{balanceLabel(summary.difference)}</h3>Brecha máxima entre equipos</div>
      <details><summary>Cómo se calcula</summary>
        <p>Se resta la media de nivel más baja de la más alta y se multiplica por 10. Hasta 3 puntos es muy equilibrado, hasta 6 equilibrado, hasta 10 moderado y sobre 10 considerable. La menor dispersión de niveles dentro de un equipo da el reconocimiento de niveles más parejos.</p>
      </details>
    </div>}
    <h3>Valoración de las cartas</h3>
    <div className="ta-matrix">
      <div><span>Equipo</span>{["GRL","ARQ","DEF","MED","DEL","Edad"].map(x=><span key={x}>{x}</span>)}<span/></div>
      {teams.map(t=><button key={t.id} style={styleFor(t)} onClick={()=>open(t.id)}>
        <span>{t.name}<Bar value={t.rating}/></span>
        {[t.rating,...t.lines,t.age?.average].map((v,i)=><span key={i}>{fmt(v)}</span>)}<ChevronRight size={14}/>
      </button>)}
    </div>
    <small>GRL es el promedio de las cartas sobre 99. Edad indica la media de las edades disponibles al cierre. Elige un equipo para ver su formación y sus atributos.</small>
    {summary && <Highlights teams={teams} summary={summary}/>}
  </>;
}

function Detail({team,teams,set,compare,children}) {
  const age=team.age;
  const strengths=lines.filter((_,i)=>team.lines[i]!=null && team.lines[i]===Math.max(...team.lines.filter(v=>v!=null)));
  return <>
    <div className="ta-pair">
      <TeamSelect teams={teams} team={team} set={set} label="Equipo a analizar"/>
      <button className="secondary" onClick={compare}>Comparar <ChevronRight size={16}/></button>
    </div>
    <div className="ta-columns" style={styleFor(team)}>
      <div>
        <div className="ta-score"><strong>{fmt(team.rating)}</strong><div>Media de cartas<small>{team.players.length} de 11 jugadores</small></div></div>
        {lines.map((line,i)=><div className="ta-line" key={line}>{line}<Bar value={team.lines[i]}/><b>{fmt(team.lines[i])}</b></div>)}
        {strengths.length>0 && <p>Mayor valoración en {strengths.join(" y ").toLowerCase()}.</p>}
        {age && <div className="ta-ages"><b>{fmt(age.average)} años de media</b> · De {age.min} a {age.max} años<small>{age.count} de 11 edades registradas</small></div>}
      </div>
      <Radar teams={[team]}/>
    </div>
    {children}
  </>;
}

function Compare({a,b,teams,left,right,view}) {
  const [line,setLine]=useState(1);
  const metrics=t=>[t.rating,...t.lines,t.age?.average,t.age?.min,t.age?.max];
  const x=metrics(a),y=metrics(b);
  return <>
    <div className="ta-pair">
      <TeamSelect teams={teams} team={a} other={b} set={left} label="Primer equipo"/>
      <b>VS</b>
      <TeamSelect teams={teams} team={b} other={a} set={right} label="Segundo equipo"/>
    </div>
    <div className="ta-columns">
      <div>{["General",...lines,"Edad media","Menor edad","Mayor edad"].map((label,i)=>
        (i<5 || x[i]!=null || y[i]!=null) && <div className="ta-duel" key={label}>
          <b style={{color:a.tone}}>{fmt(x[i])}</b><span>{label}</span><b style={{color:b.tone}}>{fmt(y[i])}</b>
          {i<5 && <div><span style={styleFor(a)}><Bar value={x[i]}/></span><span style={styleFor(b)}><Bar value={y[i]}/></span></div>}
        </div>)}</div>
      <Radar teams={[a,b]}/>
    </div>
    <h3>Cartas por posición</h3>
    <div className="ta-lines">{lines.map((label,i)=><button key={label} aria-pressed={i===line} onClick={()=>setLine(i)}>{label}</button>)}</div>
    <div className="ta-squads">{[a,b].map(t=>{
      const players=t.players.filter(p=>p.position===POSITIONS[line].id);
      return <div key={t.id} style={styleFor(t)}><h4>{t.name} · {fmt(t.lines[line])}</h4>
        <div>{players.map(p=><button key={p.id} onClick={()=>view(p.id)}>
          <PlayerCard player={p} team={t.name}/><span>{p.name}</span>
          {p.level!=null && <small>Nivel {p.level}</small>}
        </button>)}</div>
        {!players.length && <small>Por sortear</small>}
      </div>;
    })}</div>
  </>;
}

export function TeamAnalysis({state,view,children,initialStats,practice,demo}) {
  const [page,setPage]=useState(initialStats?"stats":"teams");
  const [first,left]=useState(1),[second,right]=useState(2);
  const panel=useRef(null);
  if (!state.picks.length) return children(null);
  const summary=state.picks.length===TOTAL ? state.summary ?? finalSummary(state.picks,TEAM_IDS,TOTAL) : null;
  const teams=TEAM_IDS.map((id,i)=>{
    const players=state.picks.filter(p=>p.team===id);
    const color=COLORS.find(c=>c.id===state.colors[id]);
    const tone=kitInk[color?.id] ?? color?.hex ?? palette[i];
    return {id,name:teamName(state,id),tone,players,age:summary?.ages[i],...cardSummary(players,POSITIONS)};
  });
  const a=teams[first-1],b=teams[second-1];
  function open(id) {
    left(id);
    if (id===second) right(first);
    setPage("detail");
    panel.current?.scrollIntoView({block:"start"});
  }
  return <div className="ta" ref={panel}>
    <div className="ta-tabs" role="group" aria-label="Información de equipos">
      {[[LayoutGrid,"teams","Equipos"],[BarChart3,"stats","Estadísticas"],[GitCompareArrows,"compare","Comparar"]].map(([Icon,key,label])=>
        <button key={key} aria-pressed={page===key || page==="detail" && key==="stats"} onClick={()=>setPage(key)}><Icon size={16}/>{label}</button>)}
    </div>
    {page==="teams" ? children(open,teams) :
      <section key={page} className="ta-panel">
        <div className="ta-header"><small>{summary ? "Reparto completo" : "Provisional"} · {state.picks.length}/{TOTAL}</small>
          <ShareStats title={state.event?.title} summary={summary} practice={practice} demo={demo} pair={page==="compare"?[a,b]:page==="detail"?[a]:teams}/>
        </div>
        {page==="stats" && <Overview teams={teams} summary={summary} open={open}/>}
        {page==="detail" && <Detail team={a} teams={teams} set={id=>{if (id===second) right(first);left(id)}} compare={()=>setPage("compare")}>
          {children(null,[a])}
        </Detail>}
        {page==="compare" && <Compare a={a} b={b} teams={teams} left={left} right={right} view={view}/>}
        {page!=="stats" && <button className="secondary" onClick={()=>{
          setPage("stats");
          panel.current?.scrollIntoView({block:"start"});
        }}>Ver los cuatro equipos</button>}
      </section>}
  </div>;
}
