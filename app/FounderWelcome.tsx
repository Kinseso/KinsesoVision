"use client"
import {useRef} from "react"
import {ArrowUpRight} from "lucide-react"
import VideoAssistant from "./video/VideoAssistant"
import s from "./FounderWelcome.module.css"

export default function FounderWelcome(){
 const player=useRef<HTMLVideoElement>(null)
 return <section id="founder-welcome" aria-labelledby="founder-heading" className={s.welcome}>
  <div className={s.copy}>
   <small><span aria-hidden/> FROM THE FOUNDER　/　0:18</small>
   <h2 id="founder-heading">A personal welcome from Kingsley Agbeso</h2>
   <p>When Kingsley lost his dashcam, he lost the footage too. That experience led to a question that shaped Kinseso.</p>
   <a href="/founder">Read Kingsley’s story <ArrowUpRight size={18} aria-hidden/></a>
  </div>
  <div className={s.player}>
   <video ref={player} controls playsInline preload="none" width={1280} height={720}
    aria-label="A personal welcome from Kingsley Agbeso" poster="/learn/founder.webp" src="/learn/founder.mp4">
    <track kind="captions" src="/learn/founder.en.vtt" srcLang="en" label="English"/>
    <track kind="subtitles" src="/learn/founder.fr.vtt" srcLang="fr" label="Français"/>
   </video>
   <p>AI narration based on Kingsley’s voice · AI-assisted portrait · Simulated footage</p>
   <VideoAssistant player={player} label="founder"/>
   <details className={s.transcript}>
    <summary>Welcome transcript</summary>
    <p>I’m glad you’re here. Let me show you what inspired Kinseso. Imagine coming back to your car and finding your camera gone. Which moments could you still play? Explore TrustCloud and see what reached the vault.</p>
    <a href="/learn/founder.mp4">Open the video file</a>
   </details>
  </div>
 </section>
}
