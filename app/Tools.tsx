"use client"
import {useState} from "react"
import MediaGuide from "./MediaGuide"
const tools={
 health:["Wellbeing journal","Record your own observations for this session. No medical assessment or automatic monitoring.",["Activity","Sleep duration","Energy level","Notes for my next appointment"]],
 insurance:["Policy checklist","Review your own cover. Keep policy numbers and personal data out of the pilot.",["Type of cover","Renewal month","Exclusions to check","Questions for provider"]],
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
 {kind==="insurance"&&<a href="/trust/app/incidents">Incident reports</a>}
 {kind==="dating"&&<a href="/match">Try example matches</a>}</div></article>
 {rows.length>0&&<><button onClick={()=>window.print()}>Print or save PDF</button>{rows.map((r,i)=><article key={i}><p style={{whiteSpace:"pre-line"}}>{r}</p><button onClick={()=>set(rows.filter((_,j)=>j!==i))}>Remove entry</button></article>)}</>}
 </main>
}
export function Search(){
 const [term,edit]=useState("")
 return <main className="suite"><h1>Web search</h1><p>Searches open on Google in a new tab. Your query goes to Google. This tool does not provide a VPN.</p>
 <form className="bar" action="https://www.google.com/search" target="_blank" rel="noreferrer">
 <input name="q" type="search" aria-label="Search the web" value={term} onChange={e=>edit(e.target.value)}/>
 <button disabled={!term.trim()}>Search web ↗</button></form><a href="/">Search Kinseso services</a></main>
}
export function Matches(){
 const people=[["Ari","Design","Long-term"],["Sam","Technology","Friendship"],["Alex","Travel","Long-term"]]
 const [q,filter]=useState(""),[saved,keep]=useState<string[]>([])
 return <main className="suite"><h1>Sample matches</h1><p>Fictional profiles for trying the filters. Your shortlist clears when you leave.</p>
 <div className="bar"><a href="/dating">Private preferences</a><select value={q} aria-label="Goal" onChange={e=>filter(e.target.value)}><option value="">All goals</option><option>Long-term</option><option>Friendship</option></select></div>
 <div className="cards">{people.filter(p=>!q||p[2]===q).map(([name,interest,goal])=><article key={name}><h2>{name}</h2><p>{interest} · {goal}</p><button aria-pressed={saved.includes(name)} onClick={()=>keep(saved.includes(name)?saved.filter(s=>s!==name):[...saved,name])}>{saved.includes(name)?"Remove from shortlist":"Shortlist"}</button></article>)}</div></main>
}
export function Guides(){
 return <main className="suite"><h1>Kinseso guides</h1><p>Short walkthroughs for the development pilot.</p>
 <MediaGuide name="shop"/><a href="/marketplace">Explore the catalogue</a>
 <MediaGuide name="create"/><a href="/trust/creators?view=design">Design a post</a>
 <MediaGuide name="record"/><a href="/trust/app/live">Open SecureStream</a></main>
}
