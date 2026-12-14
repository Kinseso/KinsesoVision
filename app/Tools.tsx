"use client"
import {useState} from "react"
import {groups,aliases} from "./Directory"
import {articles} from "./articles"
const tools={
 health:["Wellbeing journal","Record your own observations for this session. No medical assessment or automatic monitoring.",["Activity","Sleep hours","Energy level","Notes for my next appointment"]],
 roadmap:["Project roadmap","Keep track of a milestone and its evidence. No endorsement assessment.",["Milestone","Owner role","Status","Evidence required","Next action"]],
 map:["Route planner","Open a route in Google Maps. Only the two places you enter are sent when you open the link.",["Starting place","Destination"]]
} as const
export default function Tool({kind}:{kind:keyof typeof tools}){
 const [title,desc,fields]=tools[kind], [values,write]=useState<Record<string,string>>({}),[rows,set]=useState<string[]>([])
 const [mode,travel]=useState("driving")
 const [date,day]=useState("")
 const ready=!!values[fields[0]]?.trim() && !!values[fields[1]]?.trim()&&(kind!=="health"||(+values["Sleep hours"]>=0&&+values["Sleep hours"]<=24))
 return <main className="suite"><small>PRIVATE WORKSHEET</small><h1>{title}</h1><p>{desc}</p>
 <p>Entries stay in memory until you clear or leave this page.</p>
 <article>
 {kind==="map"?<label>Travel mode<select value={mode} onChange={e=>travel(e.target.value)}>{["driving","walking","bicycling","transit"].map(m=><option key={m}>{m}</option>)}</select></label>:<label>{kind==="health"?"Entry date":"Target date"}<input type="date" value={date} onChange={e=>day(e.target.value)}/></label>}
 {fields.map((f,i)=><label key={f}>{f}{i<2?" (required)":""}
 {f==="Energy level"||f==="Status"?<select value={values[f]||""} onChange={e=>write({...values,[f]:e.target.value})}>
 {(f==="Status"?["","Planned","In progress","Blocked","Complete"]:["","Low","Moderate","High"]).map(o=><option key={o} value={o}>{o||"Choose…"}</option>)}</select>:<input type={f==="Sleep hours"?"number":"text"} min={0} max={24} step="any" maxLength={150} value={values[f]||""} onChange={e=>write({...values,[f]:e.target.value})}/>}</label>)}
 {kind==="health"&&<small>Sleep duration must be between 0 and 24 hours. Use fictional entries only.</small>}
 {kind==="map"&&<p>Use public landmarks. Google receives both places when you open directions.</p>}
 <div className="bar">{kind==="map"?<>
 <button onClick={()=>write({[fields[0]]:values[fields[1]],[fields[1]]:values[fields[0]]})}>Swap places</button>
 {ready&&<a target="_blank" rel="noreferrer" href={"https://www.google.com/maps/dir/?api=1&travelmode="+mode+"&origin="+encodeURIComponent(values[fields[0]].trim())+"&destination="+encodeURIComponent(values[fields[1]].trim())}>Open directions ↗</a>}</>:<button className="primary" disabled={!ready} onClick={()=>{set([[...(date?[date]:[]),...fields.filter(f=>values[f]?.trim()).map(f=>f+" · "+values[f].trim())].join("\n"),...rows]);write({})}}>Add entry</button>}
 <button onClick={()=>{write({});set([]);day("");travel("driving")}}>Clear all</button>

 </div></article>
 {rows.length>0&&<><button onClick={()=>window.print()}>Print or save PDF</button>{rows.map((r,i)=><article key={i}><p style={{whiteSpace:"pre-line"}}>{r}</p><button onClick={()=>set(rows.filter((_,j)=>j!==i))}>Remove entry</button></article>)}</>}
 </main>
}
export function Search(){
 const [term,edit]=useState(""),[mode,select]=useState("Web"),[exact,toggle]=useState(false)
 const modes:Record<string,string>={Web:"",Images:"isch",Videos:"vid",News:"nws"}
 const q=term.trim().toLowerCase()
 const matches=[...groups.flatMap(([topic,,items])=>items.map(([title,url])=>({title,url,topic,body:""}))),...articles.map(a=>({title:a.title,url:"/blog/"+a.slug,topic:a.topic,body:a.body.join(" ")}))]
 .filter(x=>q&&q.split(/\s+/).every(w=>[x.title,x.topic,x.body,x.url,aliases[x.url]].join(" ").toLowerCase().includes(w)))
 return <main className="suite"><small>KINSESO　/　SEARCH</small><h1>Search apps, articles and the web</h1>
 <form action="https://www.google.com/search" target="_blank" rel="noopener noreferrer">
 <label>Search<input type="search" maxLength={250} placeholder="Try insurance or recording" value={term} onChange={e=>edit(e.target.value)}/></label>
 <input type="hidden" name="q" value={exact?'"'+term.trim()+'"':term.trim()}/>
 {modes[mode]&&<input type="hidden" name="tbm" value={modes[mode]}/>}
 <div className="bar">{Object.keys(modes).map(m=><button key={m} type="button" aria-pressed={m===mode} onClick={()=>select(m)}>{m}</button>)}
 <button type="button" aria-pressed={exact} onClick={()=>toggle(!exact)}>Exact phrase</button>
 <button className="primary" disabled={!q}>Open Google {mode} ↗</button></div></form>
 <p>Local results update here. Submitting sends your query to Google in another tab. No VPN is provided.</p>
 {q&&!matches.length&&<p>No local matches. Try a service name or <button onClick={()=>edit("")}>clear search</button>.</p>}
 <h2 aria-live="polite">{q?matches.length+" Kinseso results":"Popular destinations"}</h2>
 {!q?<div className="bar"><a href="/marketplace">Marketplace</a><a href="/insurance">Insurance</a><a href="/blog">Blog</a><a href="/">All apps</a></div>:matches.map(m=><article key={m.url}><small>{m.topic}</small><h2><a href={m.url}>{m.title}</a></h2>{m.body.slice(0,130)}</article>)}</main>
}
export function Guides(){
 const [term,edit]=useState(""),[topic,filter]=useState("All")
 const found=articles.filter(a=>(topic==="All"||a.topic===topic)&&[a.title,...a.body,a.topic].join(" ").toLowerCase().includes(term.trim().toLowerCase()))
 return <main className="suite"><small>KINSESO VISION　/　BLOG</small><h1>Stories and video guides</h1>
 <div className="bar"><input type="search" aria-label="Search articles" placeholder="Find an article" value={term} onChange={e=>edit(e.target.value)}/>
 <select aria-label="Topic" value={topic} onChange={e=>filter(e.target.value)}>{["All",...new Set(articles.map(a=>a.topic))].map(t=><option key={t}>{t}</option>)}</select>
 <button onClick={()=>{edit("");filter("All")}}>Reset</button></div><output>{found.length} articles {found.length===0&&"· Try another topic or reset filters."}</output>
 <div className="cards">{found.map(a=><article key={a.slug}><small>{a.topic} · 14 Dec 2026 {"guide" in a&&" · Video"}</small><h2><a href={"/blog/"+a.slug}>{a.title}</a></h2><p>{a.body[0]}</p></article>)}</div></main>
}
