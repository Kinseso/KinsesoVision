"use client"
import {useState} from "react"
import {groups,aliases} from "./Directory"
import {articles} from "./articles"
export function Search(){
 const [term,edit]=useState(""),[mode,select]=useState("Web"),[exact,toggle]=useState(false)
 const modes:Record<string,string>={Web:"",Images:"isch",Videos:"vid",News:"nws"}
 const [scope,chooseScope]=useState("All")
 const q=term.trim().toLowerCase()
 const matches=[...groups.flatMap(([topic,,items])=>items.map(([title,url])=>({title,url,topic,body:""}))),...articles.map(a=>({title:a.title,url:"/blog/"+a.slug,topic:a.topic,body:a.body.join(" ")}))]
 .filter(x=>{
  if(!q||scope==="Apps"&&x.body||scope==="Articles"&&!x.body)return false
  const haystack=[x.title,x.topic,x.body,x.url,aliases[x.url]].join(" ").toLowerCase()
  return exact?haystack.includes(q):q.split(/\s+/).every(w=>haystack.includes(w))
 })
 return <main className="suite"><small>KINSESO　/　SEARCH</small><h1>Search apps, articles and the web</h1>
 <article>
 <label>Search<input type="search" maxLength={250} placeholder="Try insurance or recording" value={term} onChange={e=>edit(e.target.value)}/></label>


 <div className="bar">{["All","Apps","Articles"].map(s=><button key={s} aria-pressed={scope===s} onClick={()=>chooseScope(s)}>{s}</button>)}
 <button aria-pressed={exact} onClick={()=>toggle(!exact)}>Exact phrase</button>
 <button onClick={()=>{edit("");toggle(false);chooseScope("All");select("Web")}}>Reset search</button></div>
 <details><summary>Search Google instead</summary>
 <p>Only opening the Google link sends this query to Google. No VPN is provided.</p>
 <div className="bar">{Object.keys(modes).map(m=><button key={m} aria-pressed={m===mode} onClick={()=>select(m)}>{m}</button>)}
 {q&&<a target="_blank" rel="noopener noreferrer" href={"https://www.google.com/search?"+new URLSearchParams({q:exact?'"'+term.trim()+'"':term.trim(),...(modes[mode]?{tbm:modes[mode]}:{})})}>Open Google {mode} ↗</a>}</div>
 </details></article>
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
