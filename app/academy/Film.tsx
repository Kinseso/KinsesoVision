"use client"
import {useRef,useState,useEffect} from "react"
import {read,percent,register,addTime} from "./attendance"
import {useNarration} from "../video/Narration"
import VideoAssistant from "../video/VideoAssistant"
import films from "./films.json"

export default function Film({id,f=false}:{id:keyof typeof films;f?:boolean}){
 const video=useRef<HTMLVideoElement>(null)
 const base="/learn/"+id
 const {source,choice,narrated,words}=useNarration(base,f,true,video)
 const [chapter,select]=useState(0)
 const [unavailable,failed]=useState(false)
 const stops=[0,5,7,9,11,13]
 const time=(i:number)=>Number(films.welcome[i][1])
 function jump(i:number){
  const v=video.current
  if(!v)return
  v.currentTime=time(i)
  v.play().catch(err=>{if(err.name!=="AbortError")failed(true)})
 }
 const [progress,set]=useState(0),[error,warn]=useState(false)
 useEffect(()=>{
  const v=video.current
  if(!v||id==="welcome")return
  const ticks=new Set<number>()
  try{const saved=read(id);saved?.ticks.forEach(t=>ticks.add(t));set(percent(saved))}catch{warn(true)}
  let prev=-1,time=0,last=ticks.size
  const reset=()=>{prev=-1}
  const clear=()=>{ticks.clear();set(0);last=0;reset()}
  const flush=()=>{
   if(ticks.size===last||!Number.isFinite(v.duration)||v.duration<1)return
   const entry={ticks:[...ticks],total:Math.floor(v.duration*10),date:new Date().toISOString()}
   set(percent(entry));last=ticks.size
   try{localStorage.setItem(register+id,JSON.stringify(entry));window.dispatchEvent(new Event("attendance"))}catch{warn(true)}
  }
  const stop=()=>{reset();flush()}
  const sample=()=>{
   if(document.hidden||v.paused||v.seeking)return stop()
   const now=performance.now()
   addTime(ticks,prev,v.currentTime,(now-time)/1000,v.playbackRate)
   prev=v.currentTime;time=now
   if(ticks.size-last>=10)flush()
  }
  const events={playing:sample,timeupdate:sample,seeking:stop,pause:stop,ratechange:stop,waiting:stop}
  for(const [name,fn] of Object.entries(events))v.addEventListener(name,fn)
  document.addEventListener("visibilitychange",stop)
  window.addEventListener("pagehide",stop)
  window.addEventListener("clear-watch",clear)
  return ()=>{
   flush()
   for(const [name,fn] of Object.entries(events))v.removeEventListener(name,fn)
   document.removeEventListener("visibilitychange",stop)
   window.removeEventListener("pagehide",stop)
   window.removeEventListener("clear-watch",clear)
  }
 },[id,f,source])
 useEffect(()=>{failed(false);select(0)},[source,f])
 return <div className="min-w-0 space-y-3">
  <video ref={video}
   onTimeUpdate={id==="welcome"?e=>select(stops.filter(i=>time(i)<=e.currentTarget.currentTime).at(-1)??0):undefined}
   onPlaying={()=>failed(false)} onError={()=>failed(true)} key={source+f} aria-label={films[id][0][0]} className="w-full aspect-video rounded-2xl bg-slate-950" controls playsInline preload="none" poster={base+".webp"} src={source+".mp4"}>
   <track kind="captions" src={source+".en.vtt"} srcLang="en" label="English" default={!f}/>
   <track kind="subtitles" src={base+".fr.vtt"} srcLang="fr" label="Français" default={f}/>
  </video>
  {choice}
  <VideoAssistant key={"controls"+source+f} player={video} label={id==="welcome"?"tour":"lesson"}/>
  {unavailable&&<p role="status">Playback paused or unavailable. Try the video controls, <a className="underline" href={base+".mp4"}>open the original film</a> or read the transcript below.</p>}
  {id==="welcome"&&<div className="kv-chapters" role="group" aria-label="Jump to a chapter">
   {stops.map(i=><button type="button" key={i} aria-current={chapter===i?"step":undefined}
    onClick={()=>jump(i)}><span>0:{Math.floor(time(i)).toString().padStart(2,"0")}</span> {i?films.welcome[i][0]:"TrustCloud"}</button>)}
  </div>}
  {id!=="welcome"&&<p className="text-teal-200">{f?"Visionné":"Watched"} · {progress}% {progress>=80?(f?"✓ Présent":"✓ Attended"):""} {error&&(f?"Non enregistré":"Unsaved")}</p>}
  <p className="text-sm text-slate-300">{narrated?(f?"Sous-titres en français et en anglais":"English and French captions"):(f?"Voix de synthèse en anglais · Sous-titres français":"Synthetic English narration · English and French captions")}</p>
  <details><summary className="underline cursor-pointer py-2">{f?"Lire la transcription":"Read transcript"}</summary>
   {films[id].map(([title,,line,translation],i)=><p className="py-2" key={title}>{f?translation:words?.[i]??line}</p>)}
  </details>
 </div>
}
