"use client"
import {useEffect,useRef,useState} from "react"
import {Play, Bookmark, CheckCircle2} from "lucide-react"
import {transitionLabel} from "../../trust/lib/case-timeline"
import type {CheckedClip,CaseSummary} from "../../trust/lib/check-copy"
import MjpegPlayer from "../../trust/app/MjpegPlayer"
import {timestamp} from "../../trust/app/ReviewPlayer"

const clock=(ms:number)=>new Date(ms).toISOString().slice(11,23)
const action="inline-flex items-center justify-center gap-2 rounded-xl py-3 px-4 text-sm font-bold text-slate-950 bg-teal-200 hover:bg-teal-100"
export default function Timeline({clips,details,example,lock}:{clips:CheckedClip[];details:CaseSummary;example:boolean;lock?:()=>void}){
 const [index,choose]=useState(0)
 const [lengths,measure]=useState<Record<number,number>>({})
 const [notice,say]=useState("")
 const section=useRef<HTMLElement>(null)
 const player=useRef<HTMLVideoElement>(null)
 const [avi,preview]=useState<{job:number;seek?:number}>()
 const url=useRef("")
 const run=useRef(0)
 const current=clips[index]
 useEffect(()=>{
   section.current?.scrollIntoView({block:"start"})
 },[])
 useEffect(()=>()=>{
   ++run.current
   if(url.current) URL.revokeObjectURL(url.current)
 },[])
 function show(i:number,seek?:number,advance=false){
   const video=player.current
   if(!video)return
   if(!advance)video.parentElement?.scrollIntoView({block:"nearest"})
   const job=++run.current
   const clip=clips[i]
   video.pause()
   if(url.current)URL.revokeObjectURL(url.current)
   choose(i)
   say("")
   if(clip.video.type==="video/x-msvideo"){
     video.onended=null;video.onerror=null;video.onloadedmetadata=null;video.ondurationchange=null
     video.removeAttribute("src");video.load()
     url.current=""
     preview({job,seek})
     return
   }
   preview(undefined)
   url.current=URL.createObjectURL(clip.video)
   video.src=url.current
   function record(seconds:number){
     if(job===run.current && Number.isFinite(seconds) && seconds>0)
       measure(old=>old[i]===seconds?old:{...old,[i]:seconds})
   }
   video.ondurationchange=()=>record(video.duration)
   video.onloadedmetadata=()=>{
     if(job!==run.current || seek===undefined)return
     if(seek>video.duration*1000+1){say("This mark is outside the clip.");return}
     video.currentTime=seek/1000
     say("Paused at "+timestamp(seek))
   }
   video.onended=()=>{
     if(job!==run.current)return
     record(video.currentTime)
     if(i+1<clips.length)show(i+1,undefined,true)
     else say("Timeline finished.")
   }
   video.onerror=()=>{
     if(job===run.current)say("This recording could not play. Try a compatible player with the original file.")
   }
   if(seek===undefined)void video.play().catch(()=>{
     if(job===run.current && !video.error)say("Press Play in the video controls to continue.")
   })
 }
 return <section ref={section} id="timeline" className="space-y-4 rounded-2xl border border-teal-700 bg-slate-900 p-4 sm:p-6" aria-label="Verified case timeline">
   <div className="flex flex-wrap items-center justify-between gap-3">
    <div>
     <p className="text-xs uppercase tracking-wider text-teal-200 flex gap-2 items-center"><CheckCircle2 size={16} aria-hidden/>ZIP fingerprint matched</p>
     <h2 className="mt-2 text-2xl font-bold [overflow-wrap:anywhere]">{example?"Practice timeline":details.title}</h2>
    </div>
    {lock && <button type="button" onClick={lock} className="p-3 underline text-teal-200">Lock case</button>}
    <button type="button" className={action} onClick={()=>show(0)}><Play size={17} aria-hidden/>{clips.length===1?"Play recording":"Play in order"}</button>
   </div>
   {!example && <div className="text-sm space-y-2 [overflow-wrap:anywhere]">
     <p>Saved review · Version {details.version}{details.status && " · "+details.status}</p>
     {details.notes && <p className="whitespace-pre-wrap">{details.notes}</p>}
   </div>}
   {example && <p>Three clips from the staged break-in show the approach, the broken window and the camera cutting out.</p>}
   <div className="grid gap-5 lg:grid-cols-[minmax(0,1.58fr)_minmax(0,1fr)]">
   <div className="min-w-0 space-y-3">
   {avi&&<MjpegPlayer key={avi.job} label="Timeline AVI recording" src={current.video} initialMS={avi.seek} autoPlay={avi.seek===undefined}
     onEnded={()=>{if(avi.job===run.current){if(index+1<clips.length)show(index+1,undefined,true);else say("Timeline finished.")}}}/>}
   <video ref={player} hidden={!!avi} className="aspect-video w-full rounded-xl bg-black" muted playsInline controls aria-label="Timeline recording"
     poster={example?"/trustcloud/cabin.webp":undefined}/>
   <p className="text-sm text-teal-100" aria-live="polite">Clip {index+1} of {clips.length} · {current.main?"Main":"Supporting"} · {current.modified?"File modified · ":""}{clock(current.capture)} UTC {notice}</p>
   <p className="text-sm text-slate-300">Choose a marked time to pause on that frame. {clips.length>1 && "Playback skips gaps. Camera clocks can differ. Only live captures have gap estimates."}</p>
   </div>
   <ol className="min-w-0 space-y-2 lg:max-h-[32rem] lg:overflow-y-auto lg:pr-1">
    {clips.map((c,i)=><li key={i} className={"border rounded-xl p-3 "+(index===i?"border-teal-300 bg-teal-950":"border-slate-600 bg-slate-950")}>
      <button type="button" aria-pressed={index===i} className="w-full min-h-11 text-left flex flex-wrap items-center justify-between gap-1"
        onClick={()=>show(i)}>
       <span className="font-semibold flex gap-2 items-center"><Play size={15} aria-hidden/>{i+1}. {c.main?"Main clip":"Supporting clip"}</span>
       <span className="font-mono text-sm">{c.modified?"File modified · ":""}{new Date(c.capture).toISOString().slice(0,10)} · {clock(c.capture)} UTC</span>
      </button>
      {i>0 && !c.modified && !clips[i-1].modified && <p className="text-sm text-amber-200">{transitionLabel(clips[i-1].capture,c.capture,lengths[i-1])}</p>}
      {c.moments.map(m=><button type="button" key={m.ms} onClick={()=>show(i,m.ms)}
        className="flex w-full flex-wrap items-center gap-2 text-sm text-left py-2 min-h-11 [overflow-wrap:anywhere]">
        <span className="text-teal-200 flex gap-1 items-center font-mono"><Bookmark size={14} aria-hidden/>{timestamp(m.ms)}</span>
        {m.note||"Marked moment"}
      </button>)}
    </li>)}
   </ol>
   </div>
   {example&&<div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-teal-200">
     <a href="/trustcloud/practice-timeline.zip" download className="underline py-2">Save the three-clip sample ZIP</a>
     <a href="/trustcloud/cabin.mp4" className="underline py-2">Watch the full scene as MP4</a>
   </div>}
 </section>
}
