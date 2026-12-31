"use client"
import {useEffect,useRef,useState} from "react"
import {ArrowUpRight,Play} from "lucide-react"
import Welcome from "./Welcome"
import VideoAssistant from "./video/VideoAssistant"
import s from "./FounderWelcome.module.css"

export default function FounderWelcome(){
 const player=useRef<HTMLVideoElement>(null)
 // Keep native controls until the custom play button is interactive.
 const [poster,showPoster]=useState(false)
 useEffect(()=>{
  const video=player.current
  if(video?.paused&&video.currentTime===0)showPoster(true)
 },[])
 const [failed,setFailed]=useState(false)
 function play(){
  const video=player.current
  if(!video)return
  showPoster(false)
  video.focus({preventScroll:true})
  void video.play().catch(error=>{
   if(error.name!=="AbortError"&&video.paused)setFailed(true)
  })
 }
 return <section id="founder-welcome" aria-labelledby="founder-heading" className={s.welcome}>
  <div className={s.heading}>
   <small>KINSESO VISION　/　PUBLIC BETA</small>
   <Welcome/>
  </div>
  <div className={s.player}>
   <div className={s.label}><strong>Welcome video</strong><span>From the founder · 0:18</span></div>
   <div className={s.frame}>
    <video ref={player} controls={!poster||failed} tabIndex={poster&&!failed?-1:0} playsInline preload="none" width={1280} height={720}
     onPlay={()=>showPoster(false)} onPlaying={()=>setFailed(false)} onError={()=>setFailed(true)}
     aria-label="A personal welcome from Kingsley Agbeso" poster="/learn/founder.webp" src="/learn/founder.mp4">
     <track kind="captions" src="/learn/founder.en.vtt" srcLang="en" label="English"/>
     <track kind="subtitles" src="/learn/founder.fr.vtt" srcLang="fr" label="Français"/>
    </video>
    {poster&&!failed&&<button className={s.play} type="button" aria-label="Play welcome video" onClick={play}>
     <span><Play size={24} fill="currentColor" aria-hidden/></span>
    </button>}
   </div>
   {failed&&<p role="alert">Video unavailable here. <a href="/learn/founder.mp4">Open the welcome video</a> or read the transcript below.</p>}
   <p>AI narration based on Kingsley’s voice · AI-assisted portrait · Simulated footage</p>
   <VideoAssistant player={player} label="founder"/>
   <details className={s.transcript}>
    <summary>Welcome transcript</summary>
    <p>I’m glad you’re here. Let me show you what inspired Kinseso. Imagine coming back to your car and finding your camera gone. Which moments could you still play? Explore TrustCloud and see what reached the vault.</p>
    <a href="/learn/founder.mp4">Open the video file</a>
   </details>
  </div>
  <div className={s.copy}>
   <h2 id="founder-heading">A personal welcome from Kingsley Agbeso</h2>
   <p>When Kingsley lost his dashcam, he lost the footage too. That experience led to a question that shaped Kinseso.</p>
   <a href="/founder">Read Kingsley’s story <ArrowUpRight size={18} aria-hidden/></a>
  </div>
 </section>
}
