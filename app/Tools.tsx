"use client"
import {useState} from "react"
import {groups,aliases} from "./Directory"
import {articles} from "./articles"
const tools={
 health:["Wellbeing journal","Record your own observations for this session. No medical assessment or automatic monitoring.",["Activity","Sleep duration","Energy level","Notes for my next appointment"]],
 dating:["Dating preferences","Private practice profile. No public directory, personal details or contact with real matches.",["Display alias","Interests","Relationship goals","Boundaries"]],
 logistics:["Delivery planner","Plan a trial delivery. Use area names only. No courier is dispatched.",["Collection area","Destination area","Parcel size","Preferred window"]],
 roadmap:["Project roadmap","Keep track of a milestone and its evidence. No endorsement assessment.",["Milestone","Owner role","Evidence required","Next action"]],
 map:["Route planner","Open a route in Google Maps. Only the two places you enter are sent when you open the link.",["Starting place","Destination"]]
} as const
export default function Tool({kind}:{kind:keyof typeof tools}){
 const [title,desc,fields]=tools[kind], [values,write]=useState<Record<string,string>>({}),[rows,set]=useState<string[]>([])
 const ready=!!values[fields[0]]?.trim() && !!values[fields[1]]?.trim()
 return <main className="suite"><small>PRIVATE WORKSHEET</small><h1>{title}</h1><p>{desc}</p>
 <p>Entries stay in memory until you clear or leave this page.</p>
 <article>{fields.map(f=><label key={f}>{f}<input maxLength={150} value={values[f]||""} onChange={e=>write({...values,[f]:e.target.value})}/></label>)}
 <div className="bar">{kind==="map"?ready&&<a target="_blank" rel="noreferrer" href={"https://www.google.com/maps/dir/?api=1&origin="+encodeURIComponent(values[fields[0]])+"&destination="+encodeURIComponent(values[fields[1]])}>Open directions ↗</a>:<button className="primary" disabled={!ready} onClick={()=>{set([fields.map(f=>f+" · "+(values[f]||"—")).join("\n"),...rows]);write({})}}>Add entry</button>}
 <button onClick={()=>{write({});set([])}}>Clear all</button>
 {kind==="logistics"&&<><a href="/map">Route planner</a><a href="/orders">My orders</a></>}

 {kind==="dating"&&<a href="/match">Try example matches</a>}</div></article>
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
 <h2 aria-live="polite">{q?matches.length+" Kinseso results":"Popular destinations"}</h2>
 {!q?<div className="bar"><a href="/marketplace">Marketplace</a><a href="/insurance">Insurance</a><a href="/blog">Blog</a><a href="/">All apps</a></div>:matches.map(m=><article key={m.url}><small>{m.topic}</small><h2><a href={m.url}>{m.title}</a></h2>{m.body.slice(0,130)}</article>)}</main>
}
export function Matches(){
 const people=[["Ari","Design","Long-term"],["Sam","Technology","Friendship"],["Alex","Travel","Long-term"]]
 const [q,filter]=useState(""),[saved,keep]=useState<string[]>([])
 return <main className="suite"><h1>Sample matches</h1><p>Fictional profiles for trying the filters. Your shortlist clears when you leave.</p>
 <div className="bar"><a href="/dating">Private preferences</a><select value={q} aria-label="Goal" onChange={e=>filter(e.target.value)}><option value="">All goals</option><option>Long-term</option><option>Friendship</option></select></div>
 <div className="cards">{people.filter(p=>!q||p[2]===q).map(([name,interest,goal])=><article key={name}><h2>{name}</h2><p>{interest} · {goal}</p><button aria-pressed={saved.includes(name)} onClick={()=>keep(saved.includes(name)?saved.filter(s=>s!==name):[...saved,name])}>{saved.includes(name)?"Remove from shortlist":"Shortlist"}</button></article>)}</div></main>
}
export function Guides(){
 const [term,edit]=useState(""),[topic,filter]=useState("All")
 const found=articles.filter(a=>(topic==="All"||a.topic===topic)&&[a.title,...a.body,a.topic].join(" ").toLowerCase().includes(term.trim().toLowerCase()))
 return <main className="suite"><small>KINSESO VISION　/　BLOG</small><h1>Stories and video guides</h1>
 <div className="bar"><input type="search" aria-label="Search articles" placeholder="Find an article" value={term} onChange={e=>edit(e.target.value)}/>
 <select aria-label="Topic" value={topic} onChange={e=>filter(e.target.value)}>{["All",...new Set(articles.map(a=>a.topic))].map(t=><option key={t}>{t}</option>)}</select>
 <button onClick={()=>{edit("");filter("All")}}>Reset</button></div><output>{found.length} articles</output>
 <div className="cards">{found.map(a=><article key={a.slug}><small>{a.topic} · 14 Dec 2026 {"guide" in a&&" · Video"}</small><h2><a href={"/blog/"+a.slug}>{a.title}</a></h2><p>{a.body[0]}</p></article>)}</div></main>
}
