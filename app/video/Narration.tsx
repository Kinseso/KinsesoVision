"use client"
import {useLayoutEffect,useRef,useState,type RefObject} from "react"
import catalogue from "./narration.json"

const tracks:Record<string,string[]>=catalogue
// Only the packaged editorial films in this list have a voice option.
// A device file, case original or live stream can never enter this route.
export function useNarration(base:string,french=false,initial=true,player?:RefObject<HTMLVideoElement|null>){
 const [preferred,set]=useState(initial)
 const lines=tracks[base]
 const narrated=!!lines&&preferred
 const source=narrated?"/narrated"+base:base
 // Both edits share a timeline. Only carry playback across the same film.
 const pending=useRef<{base:string,time:number,play:boolean,rate:number,volume:number,muted:boolean}|null>(null)
 function switchVoice(enabled:boolean){
  const v=player?.current
  if(v&&!v.ended&&!v.error&&(v.currentTime>0||!v.paused)){
   pending.current={base,time:v.currentTime,play:!v.paused,rate:v.playbackRate,volume:v.volume,muted:v.muted}
   v.pause()
  }
  set(enabled)
 }
 useLayoutEffect(()=>{
  const resume=pending.current,v=player?.current
  pending.current=null
  if(!v||!resume||resume.base!==base)return
  v.muted=resume.muted
  v.volume=resume.volume
  v.playbackRate=resume.rate
  // Use the media element's default playback start position until metadata arrives.
  v.currentTime=resume.time
  if(resume.play)void v.play().catch(()=>{/* The user can resume with native controls. */})
  else v.preload="metadata"
 },[base,source,player])
 const choice=lines&&<label className="flex items-center gap-2 text-sm cursor-pointer py-2 text-teal-100">
  <input type="checkbox" className="size-5 accent-teal-400" style={{flex:"0 0 1.25rem"}} checked={narrated}
   onChange={e=>switchVoice(e.target.checked)}/>
  {french?"Voix anglaise de Kingsley Agbeso recréée par IA":"Hear Kingsley Agbeso’s AI-generated voice"}
 </label>
 return {source,narrated,choice,words:narrated?lines:undefined}
}
