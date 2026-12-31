"use client"
import {useNarration} from "../../app/video/Narration"
import VideoAssistant from "../../app/video/VideoAssistant"
import {useRef,useState} from "react"
import {ArrowUpRight,ChevronRight,CirclePlay,CloudCheck,Download,Video} from "lucide-react"
import styles from "./CameraStories.module.css"
import CameraReview from "./CameraReview"
import CameraFit from "./CameraFit"
import CameraDesk from "./CameraDesk"
import PracticeCase from "./PracticeCase"

const equipment=[
 ["Dashcam","A two-lens dashcam inside a car on a rainy street","A cabin lens can see someone reaching into a parked car. A road-facing lens may miss it."],
 ["Body camera","A body camera clipped to a high-visibility work jacket","A depot worker could document damage on arrival. In the pilot, use a staged scene with permission."],
 ["Security camera","A wall-mounted security camera overlooking a depot","A fixed view could show the vehicle arriving or leaving. An authorised network feed requires a local bridge."]
] as const

export function Cameras(){
 return <div className={styles.equipment}>
  <small>CAMERA GUIDE</small>
  <a className={styles.verify} href="/trust/connect">Connect a device · phone, card, Wi-Fi or NFC</a>
  <a className={styles.verify} href="/trust/demo#camera-fit">Will my camera work? Check requirements</a>
  <h2>What can each camera see?</h2>
  <div className={styles.equipmentGrid}>{equipment.map(([title,alt,detail],i)=>
   <article key={title}>
    <div className={styles.photo} style={{backgroundPosition:["0 0","100% 0","0 100%"][i]}} role="img" aria-label={alt}/>
    <h3>{title}</h3>
    <p>{detail}</p>
   </article>)}</div>
  <p className={styles.note}>AI-generated illustrations. Hardware trials are pending. SecureStream needs a compatible browser video source or bridge, power and an open recording tab.</p>
 </div>
}
export function DemoLink({incident=false}:{incident?:boolean}){
 return <a href="/trust/demo" className={styles.promo}>
  <span className={styles.photo} style={{backgroundPosition:incident?"100% 100%":"0 0"}} aria-hidden="true"/>
  <span><small>TRUSTCLOUD · {incident?"SIMULATION":"VIDEO DEMO"}</small>
   <b>Watch the TrustCloud videos</b>
   <span>Watch the staged break-in and try your own practice case.</span>
  </span>
  <CirclePlay aria-hidden="true" size={38}/>
 </a>
}

const films=[
 {id:"cabin",label:"The break-in",title:"A parked car at dusk",duration:"0:09",
  intro:"A cabin camera records a break-in. When the picture cuts out, which clips could the driver still retrieve?",
  desc:"A hooded figure approaches a parked car. The passenger window shatters. A gloved hand reaches inside and covers the lens. The camera disconnects.",
  cue:"Simulated incident", answer:"Only clips that reached the server and passed verification are available in the vault. A pending clip can be lost with the device."},
 {id:"vault",label:"The replay",title:"Back at the depot",duration:"0:26",
  intro:"Watch the same scene pass through the recording software. A virtual camera supplies the footage in this local test.",
  desc:"The recording screen shows a virtual camera and its upload status. The operator stops recording, opens the vault and plays the saved segments in time order.",
  cue:"Local software test",answer:"The operator can replay the verified segments without the camera. A matching checksum shows that the stored bytes match the recording. It cannot prove what happened."},
 {id:"case",label:"The case",title:"From clip to case file",duration:"0:30",
  intro:"The camera is still available. Recover a queued recording, review the staged break-in and export a private case file.",
  desc:"An operator retries an upload from a local queue, reviews the original simulated recording, saves notes, downloads a ZIP and compares it with a separately saved fingerprint while offline.",
  cue:"Evidence review",answer:"Download the training ZIP, then open the checker and select the file. The checker uses the sample fingerprint. Your file stays on this device."}
] as const

export function Stories(){
 const [index,choose]=useState(0)
 const [step,next]=useState(0)
 const video=useRef<HTMLVideoElement>(null)
 const film=films[index],base="/trustcloud/"+film.id
 const {source,narrated,choice}=useNarration(base,false,true,video)
 function select(i:number){
  if(i===index)return
  video.current?.pause()
  if(video.current&&video.current.getBoundingClientRect().top<90)video.current.scrollIntoView({block:"start"})
  choose(i)
 }
 const steps=[
  ["Recording","An active browser records short segments from the camera. At this stage the only copy may be on the device.","Simulate upload"],
  ["Uploading","The browser sends the segment and its checksum. If the connection drops, the local queue may still hold a copy.","Verify example"],
  ["Verified","The server checks the stored file against the checksum. The verified segment can now be replayed from the vault.","Disconnect camera"],
  ["Camera disconnected","The verified segment remains available during its retention period. New footage stops. A lost device can take any unsent segments with it.","Replay"]
 ]
 return <main className={styles.cinema}>
  <div className={styles.stage}>
   <div className={styles.byline}><a href="/trust">Kinseso TrustCloud</a><ChevronRight size={16}/> Camera demo</div>
   <h1>What survives a break‑in?</h1>
   <div className={styles.selector} role="group" aria-label="Choose a film">
    {films.map((f,i)=><button type="button" key={f.id} aria-pressed={index===i} onClick={()=>select(i)}><span>0{i+1}</span> {f.label} <time>{f.duration}</time></button>)}
   </div>
   <div className={styles.screen}>
    <div className={styles.reel}>
     <video ref={video} key={source} poster={base+".webp"} controls playsInline preload="none" aria-label={film.title}>
      <source src={source+".mp4"} type="video/mp4"/>
      {index===0&&!narrated&&<source src={base+".webm"} type="video/webm"/>}
      <track label="English" srcLang="en" kind="captions" src={source+(narrated?".en.vtt":".vtt")}/>
     </video>
     <div className={styles.meta}><span><Video size={17} aria-hidden="true"/> {narrated?"Narrated demo":"Silent video"} · English captions</span>
      <a href={base+".mp4"} download><Download size={16}/> Save original MP4</a>
     </div>
     {choice}
     <VideoAssistant key={"controls"+source} player={video} label="demo"/>
    </div>
    <div className={styles.story} aria-live="polite">
     <small>{film.cue}</small>
     <h2>{film.title}</h2>
     <p>{film.intro}</p>
     <p>{film.answer}</p>
     {index<2?<button type="button" onClick={()=>select(index+1)}><CirclePlay size={19}/> {index===0?"Show the replay":"Watch the case review"}</button>:<>
       <a className={styles.cta} href="/trustcloud/training-case.zip" download><Download size={19}/> Save training ZIP · 1.34 MB</a>
       <a className={styles.verify} href="/recording-check#training-case">Check the training ZIP <ArrowUpRight size={17}/></a>
     </>}
     <a className={styles.verify} href="#practice" onClick={()=>video.current?.pause()}>Try a practice case <ChevronRight size={17} aria-hidden/></a>
    </div>
   </div>
   <details className={styles.text}><summary>Read the scene description</summary><p>{film.desc}</p></details>
   <p className={styles.disclosure}>Fictional footage made for this pilot. The replay uses a local test server and a virtual camera. Physical devices and field conditions still need testing.</p>
  </div>
  <div className={styles.below}>
   <CameraFit pause={()=>video.current?.pause()}/>
   <CameraDesk pause={()=>video.current?.pause()}/>
   <CameraReview onOpen={()=>video.current?.pause()}/>
   <PracticeCase onOpen={()=>video.current?.pause()}/>
   <div className={styles.process}>
    <div>
     <small>UPLOAD SIMULATION · {step+1} OF 4</small>
     <h2 aria-live="polite">{steps[step][0]}</h2><p>{steps[step][1]}</p>
     <button type="button" onClick={()=>next((step+1)%steps.length)}>{steps[step][2]} <ChevronRight size={18}/></button>
    </div>
    <div><CloudCheck size={34} color="#08776d"/><h2>Test the file yourself</h2>
     <p>Save the simulated clip locally, reload the page and check the original against a copy with one changed byte. No account or camera needed.</p>
     <a href="/founder#pilot">Open the recovery test ↗</a>
    </div>
   </div>
   <Cameras/>
   <div className={styles.links}><a href="/trust/securestream">Check camera requirements</a><a href="/blog/recording-check">Recording guide</a><a href="/founder#review">Give pilot feedback</a></div>
  </div>
 </main>
}
