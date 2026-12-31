"use client"
import {useEffect,useState,type RefObject} from "react"
import {Sparkles,ArrowUp} from "lucide-react"
import {control,parseVideo,help,registerPlayer,type Target} from "./commands"
import s from "./VideoAssistant.module.css"
export default function VideoAssistant({player,label}:{player:RefObject<HTMLVideoElement|null>;label:Target}){
 const [prompt,edit]=useState(""),[message,report]=useState("")
 useEffect(()=>{
  const v=player.current
  if(v)return registerPlayer(v,label,report)
 },[player,label])
 function ask(text:string){
  const request=parseVideo(text)
  if(!request||!player.current){report(help);return}
  report(control(player.current,request,label,report))
  edit("")
 }
 return <details className={s.bot}>
  <summary><Sparkles size={17} aria-hidden/> Ask the video assistant</summary>
  <div className={s.options}>{["Play","Rewind 5 seconds","Slow down","Normal speed"].map(q=>
   <button key={q} type="button" onClick={()=>ask(q)}>{q}</button>)}</div>
  <div className={s.row}>
   <input type="text" aria-label={"Video command for "+label} autoComplete="off" maxLength={140} value={prompt}
    onChange={e=>edit(e.target.value)} placeholder="Try “go to 0:05”" onKeyDown={e=>{
     if(e.key==="Enter"&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();ask(prompt)}
    }}/>
   <button type="button" aria-label="Run video command" disabled={!prompt.trim()} onClick={()=>ask(prompt)}><ArrowUp size={20} aria-hidden/></button>
  </div>
  <div role="status">{message||"Controls only this player. Commands stay on this device."}</div>
 </details>
}
