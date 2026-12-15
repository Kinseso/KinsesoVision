"use client"
import {useEffect,useRef,useState} from "react"
import {directions,downloadCSV,modes,summary,type Entry} from "./lib/planning"
import Care from "./health-care/Care"
import styles from "./Planner.module.css"

function Position({apply}:{apply:(value:string)=>void}){
 const generation=useRef(0)
 const [busy,wait]=useState(false)
 const [position,preview]=useState("")
 const [note,say]=useState("")
 function reset(){
  generation.current++
  wait(false);preview("");say("")
 }
 useEffect(()=>{
  window.addEventListener("pagehide",reset)
  return ()=>{generation.current++;window.removeEventListener("pagehide",reset)}
 },[])
 function locate(){
  const id=++generation.current
  preview("")
  const fail=(message:string)=>{
   if(id!==generation.current)return
   say(message+" Enter a place manually.");wait(false)
  }
  if(!window.isSecureContext||!navigator.geolocation)return fail("Location unavailable.")
  wait(true);say("Checking your location…")
  try{
   navigator.geolocation.getCurrentPosition(({coords})=>{
    if(id!==generation.current)return
    const {latitude,longitude,accuracy}=coords
    if(![latitude,longitude,accuracy].every(Number.isFinite)||Math.abs(latitude)>90||Math.abs(longitude)>180||accuracy<0||accuracy>1000)
     return fail("Position too uncertain.")
    wait(false)
    preview(latitude.toFixed(3)+", "+longitude.toFixed(3))
    say("Device accuracy estimate: "+Math.ceil(accuracy)+" m. Coordinates rounded to three decimal places. Check before use.")
   },error=>fail(error.code===1?"Location permission denied.":error.code===3?"Location timed out.":"Location unavailable."),
   {enableHighAccuracy:false,maximumAge:0,timeout:12000})
  }catch{fail("Location unavailable.")}
 }
 return <div>
  <p>Optional one-time location check. Preview an approximate start here. If used, it appears in your itinerary, exports and any directions you open in Google Maps.</p>
  <div className="bar">
   <button type="button" onClick={locate} disabled={busy}>Check my location</button>
   {(busy||position)&&<button type="button" onClick={reset}>{busy?"Cancel":"Discard location"}</button>}
  </div>
  <div role="status">{note} {position&&<bdi dir="ltr">{position}</bdi>}</div>
  {position&&<button type="button" onClick={()=>{apply(position);reset()}}>Use as starting place</button>}
 </div>
}

function Routes(){
 const [mode,travel]=useState("driving")
 const [points,set]=useState(["",""])
 const [attempt,restart]=useState(0)
 useEffect(()=>{
  function clear(){set(["",""]);restart(n=>n+1)}
  window.addEventListener("pagehide",clear)
  return ()=>window.removeEventListener("pagehide",clear)
 },[])
 const url=directions(points,mode)
 const labels=points.map((_,i)=>i===0?"Starting place":i===points.length-1?"Destination":"Stop "+i)
 function move(i:number,j:number){
  const next=points.slice()
  next.splice(j,0,...next.splice(i,1))
  set(next)
 }
 return <main className="suite">
  <small>KINSESO / TRAVEL</small><h1>Route planner</h1>
  <p>Plan the order of your stops in this tab. Use public landmarks. Google receives the places and travel mode when you open directions.</p>
  <div className={styles.panel}>
   <article className={styles.controls}>
    <label>Travel mode<select value={mode} onChange={e=>travel(e.target.value)}>
     {modes.map((m,i)=><option key={m} disabled={i===3&&points.length>2} value={m}>{["Driving","Walking","Cycling","Public transport"][i]}</option>)}
    </select></label>
    <Position key={attempt} apply={value=>set(prev=>[value,...prev.slice(1)])}/>
    {points.map((point,i)=><div key={i}>
     <label>{labels[i]}<input dir="auto" maxLength={150} autoComplete="off" value={point} onChange={e=>set(points.map((p,n)=>n===i?e.target.value:p))}/></label>
     {i>0&&i<points.length-1&&<div className="bar">
      <button aria-label={"Move stop "+i+" earlier"} disabled={i===1} onClick={()=>move(i,i-1)}>Earlier</button>
      <button aria-label={"Move stop "+i+" later"} disabled={i===points.length-2} onClick={()=>move(i,i+1)}>Later</button>
      <button aria-label={"Remove stop "+i} onClick={()=>set(points.filter((_,n)=>n!==i))}>Remove</button>
     </div>}
    </div>)}
    <p>{mode==="transit"?"Public transport supports two places.":"Add up to three stops. Remove stops to select public transport."}</p>
    <div className="bar">
     <button disabled={points.length>=5||mode==="transit"} onClick={()=>set([...points.slice(0,-1),"",points[points.length-1]])}>Add stop</button>
     <button onClick={()=>set(points.slice().reverse())}>{points.length===2?"Swap places":"Reverse route"}</button>
     <button onClick={()=>{set(["",""]);restart(n=>n+1);travel("driving")}}>Clear all</button>
    </div>
   </article>
   <article><small>ITINERARY</small><h2>{points.length} places · {points.length-1} legs</h2>
    <ol className={styles.stops}>{points.map((p,i)=><li key={i}><bdi>{p.trim()||labels[i]}</bdi></li>)}</ol>
    {url?<div className={"bar "+styles.controls}>
     <a href={url} target="_blank" rel="noopener noreferrer">Open Google Maps directions ↗</a>
     <button onClick={()=>window.print()}>Print or save PDF</button>
     <button onClick={()=>downloadCSV("itinerary",[["Order","Place","Mode"],...points.map((p,i)=>[i+1,p.trim(),mode])])}>Download itinerary</button>
    </div>:<p role="status">{points.some(p=>!p.trim())?"Enter every place to continue.":"Shorten place names and remove any | characters."}</p>}
    <p>Check the stop order in Google Maps before travelling. Some devices may omit intermediate stops.</p>
   </article>
  </div>
 </main>
}

const labels={
 health:["Activity","Sleep hours","Energy level","Notes for my next appointment"],
 roadmap:["Milestone","Owner role","Status","Evidence required","Next action"]
}
const statuses=["Planned","In progress","Blocked","Complete"]
const energy=["Low","Moderate","High"]
export default function Planner({kind}:{kind:keyof typeof labels|"map"}){
 return kind==="map"?<Routes/>:<Worksheet key={kind} kind={kind}/>
}
function Worksheet({kind}:{kind:keyof typeof labels}){
 const health=kind==="health",names=labels[kind],options=health?energy:statuses
 const dateLabel=health?"Entry date":"Target date"
 const empty=():Entry=>({id:"",date:"",fields:names.map((_,i)=>i===2&&!health?"Planned":"")})
 const [draft,write]=useState(empty),[rows,set]=useState<Entry[]>([])
 const [filter,select]=useState(""),[query,search]=useState(""),[notice,say]=useState("")
 const first=useRef<HTMLInputElement>(null)
 const visible=rows.filter(r=>(!filter||r.fields[2]===filter)&&
  [r.date,...r.fields].join(" ").toLowerCase().includes(query.trim().toLowerCase()))
 function clearFilters(){select("");search("")}
 function patch(index:number,value:string){
  write({...draft,fields:draft.fields.map((v,i)=>i===index?value:v)})
 }
 function save(){
  const fields=draft.fields.map(v=>v.trim())
  if(!fields[0]||!fields[1]){say("Fill in both required fields.");return}
  if(health&&!(Number(fields[1])>=0&&Number(fields[1])<=24)){say("Enter sleep between 0 and 24 hours.");return}
  const item={...draft,fields,id:draft.id||crypto.randomUUID()}
  set(draft.id?rows.map(row=>row.id===draft.id?item:row):[item,...rows])
  say(draft.id?"Entry updated.":"Entry added.")
  clearFilters();write(empty());first.current?.focus()
 }
 return <main className="suite">
  {health&&<Care/>}
  <small id="journal">PRIVATE WORKSHEET</small>{health?<h2>Wellbeing journal</h2>:<h1>Project roadmap</h1>}
  <p>{health?"Use fictional entries only. Sleep is averaged per entry. This journal provides no medical assessment or monitoring.":"Track milestones, owners and next actions. No endorsement assessment."}</p>
  <p>Entries stay in this tab until you leave or clear them. Exported files contain the visible entries in plain text.</p>
  <div className={styles.panel}>
   <form className={styles.controls} autoComplete="off" onSubmit={e=>{e.preventDefault();save()}}>
    <article><h2>{draft.id?"Edit entry":health?"New observation":"New milestone"}</h2>
     <label>{dateLabel}<input type="date" value={draft.date} onChange={e=>write({...draft,date:e.target.value})}/></label>
     {names.map((name,i)=><label key={name}>{name}{i<2?" (required)":""}
      {i===2?<select value={draft.fields[i]} onChange={e=>patch(i,e.target.value)}>
       {health&&<option value="">Choose…</option>}{options.map(v=><option key={v}>{v}</option>)}
      </select>:i>=3?<textarea rows={2} maxLength={500} value={draft.fields[i]} onChange={e=>patch(i,e.target.value)}/>:
      <input ref={i===0?first:undefined} type={health&&i===1?"number":"text"} min={0} max={24} step="any" required maxLength={150}
       value={draft.fields[i]} onChange={e=>patch(i,e.target.value)}/>}
     </label>)}
     {health&&<small>Sleep hours can range from 0 to 24.</small>}
     <div className="bar"><button className="primary">{draft.id?"Save changes":"Add entry"}</button>
      {draft.id&&<button type="button" onClick={()=>{write(empty());say("Edit cancelled.")}}>Cancel edit</button>}
      <button type="button" onClick={()=>{
       if((rows.length||draft.date||draft.fields.some((v,i)=>v!==empty().fields[i]))&&!window.confirm("Remove every entry and any unsaved changes?"))return
       set([]);write(empty());clearFilters();say("Worksheet cleared.")
      }}>Clear all</button>
     </div><output aria-live="polite">{notice}</output>
    </article>
   </form>
   <section>
    <dl className={styles.stats}>{summary(visible,health).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
    {rows.length>0?<><div className={styles.controls}>
     <div className="bar">
      <input type="search" autoComplete="off" aria-label="Search entries" placeholder="Search entries" value={query} onChange={e=>search(e.target.value)}/>
      <select aria-label={"Filter by "+names[2]} value={filter} onChange={e=>select(e.target.value)}>
       <option value="">All {health?"energy levels":"statuses"}</option>
       {options.map(o=><option key={o}>{o}</option>)}
      </select>
      <button onClick={clearFilters}>Reset filters</button>
     </div>
     <div className="bar">
      <button disabled={!visible.length} onClick={()=>downloadCSV(kind,[[dateLabel,...names],...visible.map(r=>[r.date,...r.fields])])}>Download CSV</button>
      <button disabled={!visible.length} onClick={()=>window.print()}>Print or save PDF</button>
     </div></div>
     <p role="status">Showing {visible.length} of {rows.length} entries</p>
     {visible.map(row=><article key={row.id}>
      <small>{row.date||"Undated"} · {row.fields[2]||"Energy unrecorded"}</small>
      <h2>{row.fields[0]}</h2>
      <dl>{names.map((name,i)=>i!==0&&i!==2&&row.fields[i]&&<div className={styles.details} key={name}><dt>{name}</dt><dd>{row.fields[i]}</dd></div>)}</dl>
      <div className="bar">
       <button disabled={!!draft.id} onClick={()=>{
        if((draft.date||draft.fields.some((v,i)=>v!==empty().fields[i]))&&!confirm("Discard the unsaved entry?"))return
        write(row);say("");first.current?.focus()
       }}>Edit entry</button>
       <button disabled={draft.id===row.id} onClick={()=>{set(rows.filter(r=>r.id!==row.id));say("Entry removed.")}}>Remove entry</button>
      </div>
     </article>)}
    </>:<article><h2>{health?"Your journal":"Your milestones"}</h2><p>Add your first entry to see the summary, search entries and export a report.</p></article>}
   </section>
  </div>
 </main>
}
