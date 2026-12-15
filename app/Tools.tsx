"use client"
import {useState} from "react"
import {articles} from "./articles"
export function Guides(){
 const [term,edit]=useState(""),[topic,filter]=useState("All")
 const found=articles.filter(a=>(topic==="All"||a.topic===topic)&&[a.title,...a.body,a.topic].join(" ").toLowerCase().includes(term.trim().toLowerCase()))
 return <main className="suite"><small>KINSESO VISION　/　BLOG</small><h1>Stories and video guides</h1>
 <div className="bar"><input type="search" aria-label="Search articles" placeholder="Find an article" value={term} onChange={e=>edit(e.target.value)}/>
 <select aria-label="Topic" value={topic} onChange={e=>filter(e.target.value)}>{["All",...new Set(articles.map(a=>a.topic))].map(t=><option key={t}>{t}</option>)}</select>
 <button onClick={()=>{edit("");filter("All")}}>Reset</button></div><output>{found.length} articles {found.length===0&&"· Try another topic or reset filters."}</output>
 <div className="cards">{found.map(a=><article key={a.slug}><small>{a.topic} · 14 Dec 2026 {"guide" in a&&" · Video"}</small><h2><a href={"/blog/"+a.slug}>{a.title}</a></h2><p>{a.body[0]}</p></article>)}</div></main>
}
