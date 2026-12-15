"use client"
import {useState,useRef,useEffect} from "react"
import {groups,aliases,matchesSearch} from "./Directory"
import {articles} from "./articles"
import styles from "./SearchDesk.module.css"

const blank=()=>({term:"",mode:"Web",exact:false,scope:"All",entries:[""],index:0})
const modes:Record<string,string>={Web:"",Images:"isch",Videos:"vid",News:"nws"}
const key="kinseso.browser.bookmarks.v1"
function destination(value:string){
 const scheme=/^[a-z][\w+.-]*:/i.test(value)
 if(!scheme&&!/^\S+\.\S+$/.test(value)&&!value.startsWith("//"))return null
 if(scheme&&!/^https:\/\//i.test(value)||/[\s\\]/.test(value)||value.startsWith("//"))return false
 try{
  const url=new URL(scheme?value:"https://"+value)
  if(url.protocol!=="https:"||url.username||url.password||!url.hostname.includes("."))return false
  return url
 }catch{return false}
}
export default function SearchDesk(){
 const [tabs,setTabs]=useState([blank()]),[active,choose]=useState(0)
 const tab=tabs[active],{term,exact,scope,mode,entries,index}=tab
 const [saved,save]=useState<string[]>([]),[notice,tell]=useState("")
 const input=useRef<HTMLInputElement>(null)
 useEffect(()=>{
  try{
   const values:unknown=JSON.parse(localStorage.getItem(key)||"[]")
   if(Array.isArray(values))save(values.filter(x=>typeof x==="string"&&x.length<=250&&destination(x)!==false).slice(0,40))
  }catch{tell("Saved bookmarks unavailable on this device.")}
 },[])
 function update(change:Partial<typeof tab>){
  setTabs(tabs.map((t,i)=>i===active?{...t,...change}:t))
 }
 function visit(value:string){
  const term=value.trim()
  if(destination(term)===false)return
  const next=entries[index]===term?entries:[...entries.slice(0,index+1),term].slice(-50)
  update({term,entries:next,index:next===entries?index:next.length-1})
 }
 function move(index:number){update({index,term:entries[index]})}
 function bookmark(value:string){
  const next=saved.includes(value)?saved.filter(v=>v!==value):[value,...saved]
  if(next.length>40){tell("Remove a bookmark to save another.");return}
  try{localStorage.setItem(key,JSON.stringify(next));save(next);tell("Bookmarks updated on this device.")}
  catch{tell("Could not save bookmarks. Check site storage permissions.")}
 }
 const value=term.trim(),address=destination(value)
 const q=value.toLowerCase()
 const google="https://www.google.com/search?"+new URLSearchParams({q:exact?'"'+value+'"':value,...(modes[mode]?{tbm:modes[mode]}:{})})
 function open(){
  if(!value||address===false)return
  visit(value)
  window.open(address?address.href:google,"_blank","noopener,noreferrer")
 }
 const matches=[...groups.flatMap(([topic,,items])=>items.map(([title,url])=>({title,url,topic,body:""}))),...articles.map(a=>({title:a.title,url:"/blog/"+a.slug,topic:a.topic,body:a.body.join(" ")}))]
 .filter(x=>{
  if(!q||scope==="Apps"&&x.body||scope==="Articles"&&!x.body)return false
  const haystack=[x.title,x.topic,x.body,x.url,aliases[x.url]].join(" ").toLowerCase()
  return exact?haystack.includes(q):matchesSearch(haystack,q)
 })
 return <main className={"suite "+styles.desk}>
 <small>KINSESO　/　BROWSER</small>
 <h1>Search apps, articles and the web</h1>
 <article>
 <div className={styles.tabs} role="group" aria-label="Search tabs">
 {tabs.map((t,i)=><button key={i} aria-pressed={i===active} onClick={()=>choose(i)}>{i+1} · {t.term||"New tab"}</button>)}
 <button disabled={tabs.length>=12} onClick={()=>{setTabs([...tabs,blank()]);choose(tabs.length);input.current?.focus()}}>＋ New tab</button>
 <button onClick={()=>{setTabs(tabs.length===1?[blank()]:tabs.filter((_,i)=>i!==active));choose(Math.max(0,active-1))}}>Close tab</button>
 </div>
 <form className={styles.toolbar} onSubmit={e=>{e.preventDefault();if(address)open();else visit(value)}}>
 <button type="button" aria-label="Back" disabled={!index} onClick={()=>move(index-1)}>←</button>
 <button type="button" aria-label="Forward" disabled={index===entries.length-1} onClick={()=>move(index+1)}>→</button>
 <button type="button" onClick={()=>visit("")}>Home</button>
 <input type="search" ref={input} aria-label="Search or enter a web address" autoComplete="off" spellCheck={false} maxLength={250} placeholder="Search Kinseso or enter a website" value={term} onChange={e=>update({term:e.target.value})}/>
 <button className="primary" disabled={!q||address===false}>{address?"Open site ↗":"Search"}</button>
 <button type="button" aria-label="Bookmark" aria-pressed={saved.includes(value)} disabled={!q||address===false} onClick={()=>bookmark(value)}>{saved.includes(value)?"★":"☆"}</button>
 </form>
 {address===false?<p role="alert">Use a valid HTTPS website without login details.</p>:address?<p>Opens <strong>{address.hostname}</strong> in a new browser tab.</p>:<p>Enter searches Kinseso. Websites and Google results open in a separate browser tab.</p>}
 <div className="bar">
 {["All","Apps","Articles"].map(s=><button key={s} aria-pressed={scope===s} onClick={()=>update({scope:s})}>{s}</button>)}
 <button aria-pressed={exact} onClick={()=>update({exact:!exact})}>Exact phrase</button>
 <button onClick={()=>update(blank())}>Reset search</button>
 </div>
 {!address&&address!==false&&<details><summary>Search Google instead</summary>
 <p>Only opening the Google link sends this query to Google. No VPN is provided.</p>
 <div className="bar">{Object.keys(modes).map(m=><button key={m} aria-pressed={m===mode} onClick={()=>update({mode:m})}>{m}</button>)}
 {q&&<a target="_blank" rel="noopener noreferrer" onClick={()=>visit(value)} href={google}>Open Google {mode} ↗</a>}</div>
 </details>}
 <details><summary>Bookmarks ({saved.length}) and history</summary>
 <p>★ saves the full address or search on this device, visible to anyone using this browser profile. Avoid saving private links. Search tabs and their history disappear on reload.</p>
 {saved.map(v=><div className="bar" key={v}><button onClick={()=>visit(v)}>{v}</button><button onClick={()=>bookmark(v)}>Remove</button></div>)}
 <h2>This tab</h2>
 <div className="bar">{entries.map((v,i)=>v&&<button key={i} onClick={()=>move(i)}>{v}</button>)}
 <button onClick={()=>update(blank())}>Clear tab history</button></div>
 </details><span role="status">{notice}</span>
 </article>
 {address===null&&<>
 {q&&!matches.length&&<p>No local matches. Try a service name or <button onClick={()=>visit("")}>clear search</button>.</p>}
 <h2 aria-live="polite">{q?matches.length+" Kinseso results":"Popular destinations"}</h2>
 {!q?<div className="bar"><a href="/marketplace">Marketplace</a><a href="/insurance">Insurance</a><a href="/blog">Blog</a><a href="/">All apps</a></div>:matches.map(m=><article key={m.url}><small>{m.topic}</small><h2><a href={m.url}>{m.title}</a></h2>{m.body.slice(0,130)}</article>)}
 </>}
 </main>
}
