"use client"
import {useNarration} from "./video/Narration"
import VideoAssistant from "./video/VideoAssistant"
import {useEffect,useRef,useState} from "react"
import {createPortal} from "react-dom"
import {Play,X,ChevronLeft,ChevronRight} from "lucide-react"
import data from "./tours.json"

type Step=[string,string,string]
const films=data as [string,string,string,Step,Step,Step][]
function topic(path:string){
 if(path==="/"||path.startsWith("/studio")||path==="/blog/first-clip")return "pilot"
 if(/arrival|gateway/.test(path))return "arrival"
 if(/insurance|compare-cover/.test(path))return "cover"
 if(/fashion/.test(path))return "fashion"
 if(/health/.test(path))return "care"
 if(/crypto|kinseso-token/.test(path))return "practice"
 if(/analytics|stats/.test(path))return "analytics"
 if(/creators|dating|match|profile/.test(path))return "social"
 if(/map$|browser/.test(path)&&path!=="/roadmap")return "travel"
 if(/marketplace|orders|food|beauty|salon|logistics|first-order/.test(path))return "shop"
 if(/devices|live|vault|evidence|incidents|recording|securestream|dashboard|ksee|^\/(ai|report)$/.test(path))return "vault"
 return "explore"
}

function Player({start,close}:{start:number;close:()=>void}){
 const [index,select]=useState(start)
 const [failed,fail]=useState(false)
 const dialog=useRef<HTMLDialogElement>(null)
 const video=useRef<HTMLVideoElement>(null)
 const [id,title,colour,...steps]=films[index]
 const {source,narrated,choice}=useNarration("/tours/"+id,false,false)
 useEffect(()=>{
  const el=dialog.current!
  el.showModal()
  return ()=>el.close()
 },[])
 useEffect(()=>{
  const el=video.current
  if(!el)return
  fail(false)
  void el.play().catch(()=>{/* Native controls allow manual playback. */})
  const pause=()=>{if(document.hidden)el.pause()}
  document.addEventListener("visibilitychange",pause)
  return ()=>{el.pause();document.removeEventListener("visibilitychange",pause)}
 },[source])
 function retry(){
  const el=video.current
  if(!el)return
  fail(false)
  el.load()
  el.focus()
  void el.play().catch(()=>{/* Leave native controls available if playback needs a gesture. */})
 }
 function change(next:number){
  fail(false)
  select((next+films.length)%films.length)
 }
 return createPortal(<dialog ref={dialog} className="kv-cinema" aria-labelledby="kv-film-title"
  style={{"--film":colour} as React.CSSProperties} onCancel={close}>
  <header><div><small>VIDEO GUIDES · {index+1} / {films.length}</small>
   <h2 id="kv-film-title" aria-live="polite">{title}</h2></div>
   <button type="button" onClick={close} aria-label="Close video guide"><X/></button></header>
  <video key={source} ref={video} src={source+".mp4"} aria-label={title+(narrated?" · narrated video guide":" · silent video guide")}
   controls playsInline muted={!narrated} onError={()=>fail(true)} width="800" height="450">
   {narrated&&<track label="English" srcLang="en" kind="captions" src={source+".en.vtt"}/>}
  </video>
  {choice}
  {failed&&<div className="flex flex-wrap items-center gap-3 my-3">
   <p role="alert">Video unavailable. You can still read the steps below.</p>
   <button type="button" className="px-4" onClick={retry}>Retry video</button>
  </div>}
  <nav aria-label="Browse video guides">
   <button type="button" aria-label="Previous guide" onClick={()=>change(index-1)}><ChevronLeft size={18}/></button>
   <select aria-label="Choose a guide" value={index} onChange={e=>change(Number(e.target.value))}>
    {films.map(([key,name],i)=><option key={key} value={i}>{name}</option>)}
   </select>
   <button type="button" aria-label="Next guide" onClick={()=>change(index+1)}><ChevronRight size={18}/></button>
  </nav>
  <VideoAssistant key={"controls"+source} player={video} label="guide"/>
  <details key={"steps-"+id} ref={node=>{if(node&&failed)node.open=true}}><summary>Read the steps</summary>
   <ol>{steps.map(([,name,line])=><li key={name}><strong>{name}.</strong> {line}</li>)}</ol>
  </details>
 </dialog>,document.body)
}

export default function MenuFilm({path}:{path:string}){
 const [open,set]=useState(false)
 const launcher=useRef<HTMLButtonElement>(null)
 if(/^\/(login|register|access|admin|staff-setup|test-centre)(\/|$)/.test(path))return null
 const start=films.findIndex(f=>f[0]===topic(path))
 const [id,title,colour]=films[start]
 return <>
  <button type="button" className="kv-film" aria-label={"Watch "+title+" video guide, 12 seconds"} aria-haspopup="dialog"
   style={{"--film":colour} as React.CSSProperties} ref={launcher} onClick={()=>set(true)}>
   <img width={48} height={48} alt="" src={"/tours/"+id+".webp"}/>
   <strong>{title}<small>12s · Video guide</small></strong><Play size={16} fill="currentColor"/>
  </button>
  {open&&<Player start={start} close={()=>{set(false);requestAnimationFrame(()=>launcher.current?.focus())}}/>}
 </>
}
