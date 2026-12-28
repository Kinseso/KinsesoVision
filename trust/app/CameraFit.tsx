"use client"
import {useState} from "react"
import {MemoryStick,Video,Radio,Network,CheckCircle2,ArrowDownRight} from "lucide-react"
import css from "./CameraFit.module.css"

const choices=[
 {title:"Back up files",icon:MemoryStick,headline:"Use a card reader or USB data connection",result:"Try an original file",next:"Check files below",checks:[
  "Your phone or computer can read the camera’s video files directly from a memory card, USB drive or export folder.",
  "Each sample is 16 MB or smaller. Supported containers include AVI, MP4, MOV, M4V, WebM, MKV, TS, MTS and M2TS.",
  "For playback, the browser must decode the video or the AVI must have one supported Motion JPEG video track. A file extension alone is insufficient."],
  limit:"Keep the original. A power-only cable cannot transfer files. If a clip exceeds the pilot limit, save it safely and use a shorter test recording."},
 {title:"Record live",icon:Video,headline:"Use a phone camera or webcam input",result:"Try a local preview",next:"Try the camera here",checks:[
  "Your operating system offers the camera as a video input. USB cameras need webcam mode or a compatible capture device.",
  "Allow video access in a secure browser. Browser recording requires WebM recording support. The microphone stays off.",
  "Keep the recording page open, the device awake and the camera powered. Check the preview and choose the right lens before starting."],
  limit:"A USB socket alone does not guarantee webcam mode. A closed or sleeping browser can stop recording."},
 {title:"Connect CCTV",icon:Network,headline:"Check for an authorised network feed",result:"Experimental bridge",next:"Read the connection steps",checks:[
  "The camera or recorder provides a documented, authorised video feed such as RTSP.",
  "An approved local gateway can supply the Kinseso bridge. This route needs separate technical setup and a dedicated local folder.",
  "A compatible desktop browser can read new bridge clips. Keep the original recorder files separately."],
  limit:"This produces converted clips. Direct ONVIF management and generic internet camera pairing are unavailable. Never publish a private stream address."},
 {title:"Control a camera",icon:Radio,headline:"Check the exact model and firmware",result:"Direct control pending",next:"Try a card instead",checks:[
  "The manufacturer permits a direct connection from Kinseso, with secure pairing and documented commands.",
  "The exact firmware passes live viewing, controls, file retrieval, recovery and account separation tests.",
  "Each function must work on the chosen model. Wi-Fi, 4G or 5G alone does not guarantee remote control."],
  limit:"No external dashcam has passed this full test yet. GPLUSPR, including possible W6, W6N and W6S variants, is under review. Use removable storage if available."}
] as const

export default function CameraFit({pause}:{pause:()=>void}){
 const [selected,pick]=useState(0)
 const current=choices[selected]
 const files=selected===0||selected===3
 return <section id="camera-fit" aria-labelledby="camera-fit-title" className={css.fit}>
  <small>TRUSTCLOUD / COMPATIBILITY</small>
  <h2 id="camera-fit-title">Will my camera work?</h2>
  <p>Camera Wi-Fi is optional for file backup. Choose what you want to do and check the requirements.</p>
  <div role="group" aria-label="How will you use your camera?" className={css.grid}>
   {choices.map(({title,icon:Icon},i)=><button key={title} type="button" aria-pressed={selected===i} onClick={()=>{pause();pick(i)}}><Icon size={21} aria-hidden/>{title}</button>)}
  </div>
  <div className={css.result} aria-live="polite">
   <div>
    <b>{current.result}</b>
    <h3>{current.headline}</h3>
    <p>{current.limit}</p>
    <a href={files?"#camera-check":selected===1?"#camera":"/trust/app/live"} onClick={()=>{
     pause()
     if(files){const panel=document.getElementById("camera-check");if(panel instanceof HTMLDetailsElement)panel.open=true}
    }}>{current.next}<ArrowDownRight size={18} aria-hidden/></a>
   </div>
   <ul>{current.checks.map(text=><li key={text}><CheckCircle2 size={19} aria-hidden/>{text}</li>)}</ul>
  </div>
  <p><a href="/trust/connect" target="_blank" rel="noreferrer"><strong>Connect a device · phone, card, Wi-Fi or NFC ↗</strong></a></p>
  <p><strong>For cloud protection</strong> · The uploading device needs internet, a signed-in account, recording access, available storage and permission to use the footage. Check the Vault receipt and playback before relying on a backup.</p>
  <div className={css.future}><strong>Kinseso cameras · Planned</strong><p>We are exploring dashcams and body cameras that connect directly to TrustCloud. We will list recommended models here after supplier checks and physical testing. No Kinseso camera is available to order yet.</p></div>
 </section>
}
