"use client"
import {useState,useRef,useEffect} from "react"
import {ArrowLeft,ArrowRight,ArrowUpRight,BookOpen,Bookmark,Compass,Globe,Home,LayoutGrid,MapPin,RotateCcw,Search,ShieldCheck,ShoppingBag,Star,X} from "lucide-react"
import {groups,aliases,matchesSearch} from "./Directory"
import {articles} from "./articles"
import {Panel,pageCount,snapshot,type SearchState} from "./browser-engine/panel"
import {risky} from "./browser-engine/rank"
import type {Mode} from "./browser-engine/sources"
import {Voice} from "./browser-engine/voice"
import styles from "./SearchDesk.module.css"

const destinations=[
 ["TrustCloud","/trust/app/dashboard",ShieldCheck],["Marketplace","/marketplace",ShoppingBag],
 ["Academy","/academy",BookOpen],["Map","/map",MapPin],["Blog","/blog",Compass],["All apps","/#all-apps",LayoutGrid]
] as const
const blank=()=>({term:"",mode:"Web",exact:false,scope:"Web",result:undefined as SearchState|undefined,entries:[""],index:0})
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
 const [closed,keepClosed]=useState<ReturnType<typeof blank>|null>(null)
 const [needle,filter]=useState("")
 const tab=tabs[active],{term,exact,scope,mode,entries,index}=tab
 const [saved,save]=useState<string[]>([]),[notice,tell]=useState("")
 const input=useRef<HTMLInputElement>(null)
 const results=useRef<HTMLHeadingElement>(null)
 const [privateMode,setPrivate]=useState(false)
 const normal=useRef<{tabs:typeof tabs;active:number;closed:typeof closed}|null>(null)
 const sequence=useRef(0)
 const requests=useRef(new Map<number,AbortController>())
 useEffect(()=>{const all=requests.current;return ()=>all.forEach(c=>c.abort())},[])
 const searchId=tab.result?.id
 useEffect(()=>{
  if(searchId){
   results.current?.focus({preventScroll:true})
   results.current?.scrollIntoView({block:"start"})
  }
 },[searchId])
 useEffect(()=>{
  if(tab.result&&!tab.result.waiting&&document.activeElement===results.current){
   results.current?.scrollIntoView({block:"start"})
  }
 },[tab.result?.waiting])
 function privacy(){
  if(privateMode&&normal.current){
   const board=normal.current
   setTabs(board.tabs);choose(board.active);keepClosed(board.closed);normal.current=null
  }else{
   normal.current={tabs,active,closed}
   setTabs([blank()]);choose(0);keepClosed(null)
  }
  filter("");tell("");setPrivate(!privateMode)
  if(library.current)library.current.open=false
 }
 const strip=useRef<HTMLDivElement>(null)
 const library=useRef<HTMLDetailsElement>(null)
 useEffect(()=>{
  const row=strip.current,current=row?.querySelector<HTMLElement>('button[aria-pressed="true"]')
  if(row&&current)row.scrollLeft=current.offsetLeft-(row.clientWidth-current.offsetWidth)/2
 },[active,tabs.length])
 function add(t=blank()){
  if(tabs.length>=12)return
  const reuse=!!closed&&t===closed&&tabs.length===1&&term===""&&entries.length===1
  setTabs(reuse?[t]:[...tabs,t]);choose(reuse?0:tabs.length)
  if(t===closed)keepClosed(null)
  tell("");input.current?.focus()
 }
 function close(){
  if(!privateMode&&(term.trim()||entries.length>1))keepClosed(tab)
  setTabs(tabs.length===1?[blank()]:tabs.filter((_,i)=>i!==active))
  choose(Math.max(0,active-1));tell("")
 }
 useEffect(()=>{
  try{
   const values:unknown=JSON.parse(localStorage.getItem(key)||"[]")
   if(Array.isArray(values))save([...new Set(values.filter(x=>typeof x==="string"&&x.trim()&&x.length<=250&&destination(x)!==false))].slice(0,40))
  }catch{tell("Saved bookmarks unavailable on this device.")}
 },[])
 function update(change:Partial<typeof tab>){
  if(tab.result?.waiting)requests.current.get(tab.result.id)?.abort()
  setTabs(old=>old.map((t,i)=>i===active?{...t,result:undefined,...change}:t))
 }
 function visit(value:string,result?:SearchState){
  const term=value.trim()
  if(destination(term)===false)return
  if(privateMode){update({term,entries:[""],index:0,result});return}
  const next=entries[index]===term?entries:[...entries.slice(0,index+1),term].slice(-50)
  update({term,result,entries:next,index:next===entries?index:next.length-1})
 }
 function move(index:number){update({index,term:entries[index]})}
 function bookmark(value:string){
  if(privateMode)return
  const next=saved.includes(value)?saved.filter(v=>v!==value):[value,...saved]
  if(next.length>40){tell("Remove a bookmark to save another.");return}
  try{localStorage.setItem(key,JSON.stringify(next));save(next);tell("Bookmarks updated on this device.")}
  catch{tell("Could not save bookmarks. Check site storage permissions.")}
 }
 const value=term.trim(),address=destination(value)
 const query=exact?'"'+value+'"':value
 const found=saved.filter(v=>v.toLowerCase().includes(needle.trim().toLowerCase()))
 function forget(){
  if(!window.confirm("Remove all saved bookmarks from this browser profile?"))return
  try{localStorage.removeItem(key);save([]);filter("");tell("Bookmarks removed from this device.")}
  catch{tell("Could not clear bookmarks. Check site storage permissions.")}
 }
 const q=value.toLowerCase()
 const google="https://www.google.com/search?"+new URLSearchParams({q:query,...(modes[mode]?{tbm:modes[mode]}:{})})
 const web=scope==="Web"
 const checkAddress=()=>!address||!risky(address)||window.confirm("Check this unusual address carefully before continuing. It may disguise a different site. Open "+address.hostname+"?")
 function run(type:Mode){
  if(!value||address!==null||!web)return
  const id=++sequence.current
  const state:SearchState={id,mode:type,term:value,exact,local:privateMode,waiting:!privateMode,hits:[],failed:[]}
  visit(value,state)
  if(privateMode)return
  const controller=new AbortController()
  requests.current.set(id,controller)
  const timeout=setTimeout(()=>controller.abort(),8500)
  function finish({hits,failed}:Pick<SearchState,"hits"|"failed">){
   const result={...state,hits,failed,waiting:false}
   // Complete only the initiating search, including a background or recently closed tab.
   const settle=(t:typeof tab)=>t.result?.id===id?{...t,result}:t
   setTabs(old=>old.map(settle))
   keepClosed(t=>t?settle(t):null)
   const board=normal.current
   if(board){
    board.tabs=board.tabs.map(settle)
    if(board.closed)board.closed=settle(board.closed)
   }
  }
  fetch("/api/v1/search",{method:"POST",credentials:"omit",cache:"no-store",signal:controller.signal,
   headers:{"Content-Type":"application/json"},body:JSON.stringify({q:value,mode:type,exact})})
   .then(async r=>{
    if(!r.ok)return finish({hits:[],failed:[r.status===429?"Search limit reached. Live results temporarily":"Live results"]})
    const data=await r.json()
    if(!Array.isArray(data.hits)||!Array.isArray(data.failed))throw Error("Invalid response")
    finish(data)
   }).catch(()=>finish({hits:[],failed:["Live results"]}))
   .finally(()=>{clearTimeout(timeout);requests.current.delete(id)})
 }
 function submit(){
  if(!value||address===false)return
  if(address){
   if(!checkAddress())return
   visit(value)
   window.open(address.href,"_blank","noopener,noreferrer")
  }else if(web)run("Web")
  else{
   visit(value)
   results.current?.focus({preventScroll:true})
   results.current?.scrollIntoView({block:"center"})
  }
 }
 const matches=[...groups.flatMap(([topic,,items])=>items.map(([title,url])=>({title,url,topic,body:""}))),...articles.map(a=>({title:a.title,url:"/blog/"+a.slug,topic:a.topic,body:a.body.join(" ")}))]
 .filter(x=>{
  if(!q||scope==="Apps"&&x.body||scope==="Articles"&&!x.body)return false
  const haystack=[x.title,x.topic,x.body,x.url,aliases[x.url]].join(" ").toLowerCase()
  return exact?haystack.includes(q):matchesSearch(haystack,q)
 })
 return <main className={"suite "+styles.desk}>
  <header className={styles.head}>
   <div className={styles.brand}><span><Globe size={28} aria-hidden/></span><h1>Kinseso Browser</h1></div>
   {!privateMode&&<button type="button" onClick={()=>{
    if(library.current){library.current.open=true;library.current.querySelector("summary")?.focus();library.current.scrollIntoView({block:"center"})}
   }}><Bookmark size={17} aria-hidden/>Saved · {saved.length}</button>}
  </header>
  <section aria-label="Browser controls" className={styles.panel}>
   <div className={styles.rail}>
    <div ref={strip} className={styles.tabs} role="group" aria-label="Search tabs">
     {tabs.map((t,i)=><button key={i} aria-pressed={i===active} onClick={()=>{choose(i);tell("")}}>
      <span>{i+1} · {t.term||"New tab"}</span>
     </button>)}
    </div>
    <div className={styles.tabActions}>
     <button aria-label="＋ New tab" title="New tab" disabled={tabs.length>=12} onClick={()=>add()}>＋ <span>New tab</span></button>
     <button aria-label="Close tab" title="Close tab" onClick={close}><X size={18} aria-hidden/></button>
    </div>
   </div>
   {(closed||tabs.length===12)&&<div className={styles.undo}>
    {tabs.length===12&&<span>12 tabs open. Close one to add another.</span>}
    {closed&&<><button onClick={()=>add(closed)} disabled={tabs.length>=12}><RotateCcw size={14} aria-hidden/>Reopen closed tab</button>
     <button onClick={()=>keepClosed(null)}>Forget closed tab</button></>}
   </div>}
   <form role="search" className={styles.toolbar} onSubmit={e=>{e.preventDefault();submit()}}>
    <div className={styles.nav}>
     <button type="button" aria-label="Back" title="Back" disabled={!index} onClick={()=>move(index-1)}><ArrowLeft size={19}/></button>
     <button type="button" aria-label="Forward" title="Forward" disabled={index===entries.length-1} onClick={()=>move(index+1)}><ArrowRight size={19}/></button>
     <button type="button" aria-label="Home" title="Home" onClick={()=>visit("")}><Home size={18}/></button>
    </div>
    <label className={styles.box}><Search size={19} aria-hidden/>
     <input type="search" ref={input} enterKeyHint={address?"go":"search"} aria-label="Search or enter a web address" aria-describedby="search-hint" autoComplete="off" spellCheck={false} maxLength={250}
       placeholder={web?(privateMode?"Search this device’s index":"Search or type a URL"):"Search Kinseso or type a URL"} value={term} onChange={e=>{update({term:e.target.value});tell("")}}/>
    </label>
    {!privateMode&&<button type="button" aria-label="Bookmark" title={saved.includes(value)?"Remove bookmark":"Save bookmark"} aria-pressed={saved.includes(value)}
       disabled={!q||address===false} onClick={()=>bookmark(value)}><Star size={19} fill={saved.includes(value)?"currentColor":"none"}/></button>}
    <button className={styles.submit} disabled={!q||address===false}>{address?"Open site ↗":"Search"}</button>
   </form>
   {address===false?<p role="alert">Use a valid HTTPS website without login details.</p>:address?
    <p>Opens <strong>{address.hostname}</strong> in a new tab. <a href={address.href} rel="noreferrer" onClick={e=>{if(checkAddress())visit(value);else e.preventDefault()}}>Open here instead</a></p>:
    <div className={styles.filters} role="group" aria-label="Search in">
     {["Web","Kinseso","Apps","Articles"].map(s=><button key={s} aria-pressed={scope===s} onClick={()=>update({scope:s})}>{s}</button>)}
     <button className={styles.exact} aria-label="Exact phrase" aria-pressed={exact} onClick={()=>update({exact:!exact})}>Exact<span className={styles.phrase}> phrase</span></button>
    </div>}
   <div className={styles.info}>
    <span id="search-hint">{address===null&&(web?
     (privateMode?"Private · saved index only.":"Results open here. No sign-in needed."):
     "Search stays on Kinseso.")}</span>
    <button onClick={()=>{update(blank());tell("");input.current?.focus()}}>Reset search</button>
   </div>
   <div className={styles.tools}>
    <button type="button" aria-pressed={privateMode} onClick={privacy}>{privateMode?"Exit private":"Private"}</button>
    {!privateMode&&<Voice key={active} onText={text=>{update({term:text});input.current?.focus()}}/>}
    <details><summary>About search</summary>
     <p>Our index contains {pageCount} public pages as of {snapshot}, plus a small site directory. Live sources add English Wikipedia, GOV.UK and Wikimedia Commons. Coverage is limited.</p>
     <p>Private searches use only this downloaded index. Leaving private mode forgets these tabs. Your browser, network and sites you visit may still record activity. Address checks flag some unusual links and cannot guarantee safety.</p>
     <p>To install, use Add to Home Screen in the iPhone Share menu, or Install app in Chrome or Edge where available.</p>
    </details>
   </div>
   {privateMode?<p className={styles.disclosure}>Search terms stay on this device. No new bookmarks or search history. Opening a site leaves private search.</p>:
    address===null&&<>
     {web&&<p className={styles.disclosure}>Submitting sends your words to Kinseso and relevant sources from Wikipedia, GOV.UK or Wikimedia Commons. Avoid private information.</p>}
     <div className={styles.providers}>
      <details>
       <summary>Google search options</summary>
       <div className={styles.filters}>{Object.keys(modes).map(m=><button key={m} aria-pressed={m===mode} onClick={()=>update({mode:m})}>{m}</button>)}</div>
       <p>{q?"Choose a type, then open the Google link.":"Enter a search above to use Google."}</p>
      </details>
      {q&&<div className={styles.alternate} aria-label="Optional search engines" role="group">
       <a target="_blank" rel="noopener noreferrer" onClick={()=>visit(value)} href={google}>Google{mode==="Web"?"":" "+mode} ↗</a>
       <a href={"https://www.bing.com/search?"+new URLSearchParams({q:query})} target="_blank" rel="noopener noreferrer" onClick={()=>visit(value)}>Bing ↗</a>
       <a href={"https://duckduckgo.com/?"+new URLSearchParams({q:query})} target="_blank" rel="noopener noreferrer" onClick={()=>visit(value)}>DuckDuckGo ↗</a>
      </div>}
     </div>
    </>}
   {!privateMode&&<details className={styles.library} ref={library}>
    <summary>Bookmarks ({saved.length}) and history</summary>
    <p>Bookmarks are visible to everyone using this browser profile. Avoid saving private links. Reload to forget all search tabs, including the last closed tab.</p>
    {!!saved.length&&<>
     <label>Find a bookmark<input type="text" value={needle} autoComplete="off" maxLength={250} onChange={e=>filter(e.target.value)}/></label>
     {!found.length&&<p>No bookmarks match that filter.</p>}
     {found.map(v=><div className={styles.saved} key={v}><button onClick={()=>{visit(v);input.current?.focus()}}>{v}</button><button onClick={()=>bookmark(v)}>Remove</button></div>)}
     <button onClick={forget}>Remove all bookmarks</button>
    </>}
    <h2>This tab</h2>
    <div className={styles.history}>
     {entries.map((v,i)=>v&&<button key={i} onClick={()=>move(i)}>{v}</button>)}
     <button onClick={()=>{update(blank());keepClosed(null);tell("Tab cleared. Closed tab forgotten.")}}>Clear tab history</button>
    </div>
   </details>}
   <span role="status">{notice}</span>
  </section>
  {tab.result&&<>
   <h2 className={styles.heading} tabIndex={-1} ref={results}>{privateMode?"Private results":"Results"} for “{tab.result.term}”</h2>
   <Panel state={tab.result} run={run}/>
  </>}
  {address===null&&!tab.result&&<>
   {(!q||!web||matches.length>0)&&<h2 ref={results} tabIndex={-1} aria-live="polite">{!q?"Quick links":web?"Kinseso suggestions":matches.length+" Kinseso results"}</h2>}
   {q&&!web&&!matches.length&&<p>No matches here. Try another term or <button onClick={()=>{visit("");input.current?.focus()}}>clear search</button>.</p>}
   {!q?<div className={styles.links}>{destinations.map(([name,url,Icon])=>
    <a key={url} href={url}><span><Icon size={22} aria-hidden/></span>{name}</a>)}</div>:
    <div className={styles.results}>{matches.map(m=><article key={m.url}><small>{m.topic}</small><h2><a href={m.url}>{m.title} <ArrowUpRight size={16} aria-hidden/></a></h2>{m.body.slice(0,130)}</article>)}</div>}
  </>}
 </main>
}
