"use client"
import {useRef} from "react"
import {useNarration} from "./video/Narration"
import VideoAssistant from "./video/VideoAssistant"
import guides from "./guides.json"
export default function MediaGuide({name}:{name:keyof typeof guides}){
 const player=useRef<HTMLVideoElement>(null)
 const {source,narrated,choice,words}=useNarration("/guides/"+name,false,true,player)
 const [title,...steps]=guides[name]
 return <details className="kv-guide">
 <summary>{String(title)} · 12 sec video and transcript</summary>
 <video key={source} ref={player} width={800} height={450} controls playsInline preload="none" aria-label={String(title)} src={source+".mp4"}>
 <track kind="captions" srcLang="en" label="English" src={source+(narrated?".en.vtt":".vtt")}/>
 </video>
 {choice}
 <VideoAssistant key={"controls"+source} player={player} label="guide"/>
 {words&&<p>{words.join(" ")}</p>}
 <ol>{steps.map(([a,b])=><li key={a}><strong>{a}.</strong> {b}</li>)}</ol></details>
}
