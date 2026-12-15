"use client"
import {useEffect,useRef,useState} from "react"
import {Sparkles} from "lucide-react"

import {activeTick,reminderDue,reminderInterval as week} from "../lib/pilot-reminder"
export default function PilotInvite({creator,paused}:{creator:string;paused:boolean}){
 const key="kv.social.pilot.1."+creator
 const [visible,show]=useState(false)
 const [muted,mute]=useState(false)
 const [error,warn]=useState(false)
 const seconds=useRef(0)
 const card=useRef<HTMLElement>(null)

 function preference(off:boolean){
  show(false)
  try{
   localStorage.setItem(key,off?"off":String(Date.now()+week))
   mute(off);warn(false)
  }catch{warn(true)}
 }

 useEffect(()=>{
  function sync(e?:StorageEvent){
   if(e&&e.key!==key&&e.key!==null)return
   if(e)show(false)
   try{mute(localStorage.getItem(key)==="off")}catch{warn(true)}
  }
  sync()
  window.addEventListener("storage",sync)
  return ()=>window.removeEventListener("storage",sync)
 },[key])

 useEffect(()=>{
  if(paused||muted||error){show(false);return}
  if(visible)return
  function due(){
   try{
    const value=localStorage.getItem(key)
    return reminderDue(value,Date.now())
   }catch{return false}
  }
  if(!due()||new URLSearchParams(location.search).has("view"))return
  const controller=new AbortController()
  let lastAction=-Infinity,pending=false
  function interact(){lastAction=Date.now()}
  function browsing(){
   const feed=document.getElementById("social-saved")
   return !document.hidden&&document.hasFocus()&&!!feed&&feed.getBoundingClientRect().top<innerHeight&&
    !document.querySelector('input:focus,textarea:focus,select:focus,[contenteditable]:focus,dialog[open],details[open],.kv-help [aria-expanded="true"],#call-panel[data-occupied="true"],video:fullscreen')&&
    !Array.from(document.querySelectorAll("video,audio")).some(el=>!(el as HTMLMediaElement).paused)
  }
  async function offer(){
   try{
    const response=await fetch("/api/v1/release",{cache:"no-store",signal:controller.signal})
    if(!response.ok||(await response.json()).localStudio!==true)return
    const claim=()=>{
     if(controller.signal.aborted||!due()||!browsing())return
     localStorage.setItem(key,String(Date.now()+week))
     show(true)
    }
    if(navigator.locks)await navigator.locks.request(key,claim)
    else claim()
   }catch{/* Skip optional invitations when storage or the studio is unavailable. */}
  }
  const events=["scroll","pointerdown","keydown"]
  events.forEach(event=>window.addEventListener(event,interact,{passive:true}))
  const timer=setInterval(()=>{
   const idle=Date.now()-lastAction
   if(pending||idle>30000)return
   seconds.current=activeTick(seconds.current,idle,browsing())
   if(seconds.current===45){pending=true;seconds.current=0;void offer()}
  },1000)
  return ()=>{
   clearInterval(timer);controller.abort()
   events.forEach(event=>window.removeEventListener(event,interact))
  }
 },[key,paused,muted,error,visible])

 useEffect(()=>{
  if(!visible)return
  function dismiss(event:Event){
   if(event instanceof KeyboardEvent&&event.key!=="Escape")return
   if(event.type==="focusin"&&card.current?.contains(event.target as Node))return
   show(false)
  }
  const started=Date.now()
  const timer=setInterval(()=>{
   if(document.querySelector('#call-panel[data-occupied="true"],.kv-help [aria-expanded="true"]')||
      Date.now()-started>=20000&&!card.current?.matches(":hover,:focus-within"))show(false)
  },1000)
  document.addEventListener("keydown",dismiss)
  document.addEventListener("focusin",dismiss)
  document.addEventListener("visibilitychange",dismiss)
  return ()=>{
   clearInterval(timer)
   document.removeEventListener("keydown",dismiss)
   document.removeEventListener("focusin",dismiss)
   document.removeEventListener("visibilitychange",dismiss)
  }
 },[visible])

 if(error)return <small>Creative reminders unavailable in this browser.</small>
 if(muted)return <button type="button" className="pill" onClick={()=>preference(false)}>Resume weekly Creative Pilot tips</button>
 if(!visible||paused)return null
 return <aside ref={card} className="pilot-invite" aria-label="Creative Pilot tip">
  <div role="status">
   <strong><Sparkles size={18} aria-hidden="true"/> AI Creative Pilot</strong>
   <h3>Got an idea for your next post?</h3>
   <p>Turn your photos and words into a captioned video in the free editor. No AI credits needed.</p>
  </div>
  <a href="/studio/local" target="_blank" rel="noopener noreferrer" onClick={()=>show(false)}>Open Creative Pilot ↗</a>
  <div className="invite-choices">
   <button type="button" onClick={()=>show(false)}>Not now</button>
   <button type="button" onClick={()=>preference(true)}>Don’t show again</button>
  </div>
 </aside>
}
