"use client"
import {useEffect,useRef,useState} from "react"
import {Camera,Video,ShieldCheck} from "lucide-react"
import {cameraRequest,resolutions} from "../lib/camera-adapters"
import {readClip,type Review} from "../lib/camera-review"
import {importBytes} from "../lib/video-files"
import s from "./CameraDesk.module.css"

type Phase="idle"|"opening"|"live"|"recording"|"finishing"|"review"
function release(stream:MediaStream|null){stream?.getTracks().forEach(t=>{t.onended=null;t.onmute=null;t.stop()})}
function save(blob:Blob,name:string){
 const a=document.createElement("a"),url=URL.createObjectURL(blob)
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
}

export default function CameraDesk({pause,queue,busy}:{pause?:()=>void;queue?:(file:File)=>void;busy?:boolean}){
 const [phase,setPhase]=useState<Phase>("idle"),[notice,say]=useState("Camera off. No connection requested.")
 const [permission,allow]=useState(false),[audio,mic]=useState(false)
 const [input,pick]=useState(""),[height,prefer]=useState(720),[seconds,duration]=useState(10)
 const [sources,list]=useState<MediaDeviceInfo[]>([]),[elapsed,clock]=useState(0)
 const [format,mime]=useState(""),[clip,review]=useState<Review>(),[url,link]=useState("")
 const [error,warn]=useState(""),[confirm,discard]=useState(false)
 const player=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null)
 const recorder=useRef<MediaRecorder|null>(null),session=useRef(0),timer=useRef<number|undefined>(undefined)
 const connected=phase==="live"||phase==="recording", idle=phase==="idle"
 function disconnect(){
  window.clearInterval(timer.current)
  release(stream.current);stream.current=null
  if(player.current)player.current.srcObject=null
 }
 function reset(){
  session.current++
  const rec=recorder.current
  recorder.current=null
  if(rec&&rec.state!=="inactive")rec.stop()
  disconnect()
  setPhase("idle");allow(false);mic(false);clock(0);discard(false);review(undefined);link("")
  say("Camera off. No clip is held in this workspace.");warn("")
 }
 function stop(message:string){
  const rec=recorder.current
  if(!rec){reset();say(message);return}
  if(rec.state==="inactive")return
  setPhase("finishing");say(message);rec.stop();disconnect()
 }
 useEffect(()=>{
  function hidden(){if(document.hidden&&(stream.current||recorder.current))stop("Preview stopped when the page was hidden. Check any partial recording.")}
  function leave(e:BeforeUnloadEvent){
   if(recorder.current||player.current?.getAttribute("src")?.startsWith("blob:")){e.preventDefault();e.returnValue=true}
  }
  document.addEventListener("visibilitychange",hidden)
  window.addEventListener("pagehide",reset)
  window.addEventListener("beforeunload",leave)
  return ()=>{
   document.removeEventListener("visibilitychange",hidden)
   window.removeEventListener("pagehide",reset)
   window.removeEventListener("beforeunload",leave)
   session.current++
   if(recorder.current?.state==="recording")recorder.current.stop()
   disconnect()
  }
 },[])
 useEffect(()=>{if(url)return()=>URL.revokeObjectURL(url)},[url])
 async function connect(){
  if(!permission||stream.current||!idle)return
  const token=++session.current
  pause?.();warn("");setPhase("opening");say("Waiting for permission on this device…")
  try{
   const cam=await navigator.mediaDevices.getUserMedia({...cameraRequest(input,height),audio})
   if(token!==session.current){release(cam);return}
   if(document.hidden||!player.current){release(cam);reset();return}
   stream.current=cam
   const v=player.current
   const tracks=cam.getTracks()
   if(!tracks.length||!cam.getVideoTracks().length||tracks.some(t=>t.readyState!=="live")||(!audio&&cam.getAudioTracks().length))throw Error()
   for(const track of tracks){
    track.onended=track.onmute=()=>{
     if(token!==session.current)return
     stop("Camera interrupted. Review any saved portion.")
     warn("Signal interrupted. Check the source. An interruption alone cannot establish tampering.")
    }
   }
   v.srcObject=cam
   await v.play()
   if(token!==session.current||stream.current!==cam)return
   const track=cam.getVideoTracks()[0]
   const devices=(await navigator.mediaDevices.enumerateDevices().catch(()=>[])).filter(x=>x.kind==="videoinput"&&x.deviceId)
   if(token!==session.current||stream.current!==cam)return
   list(devices)
   const actual=track.getSettings().deviceId
   pick(devices.some(d=>d.deviceId===actual)?actual||"":"")
   const choice=typeof MediaRecorder==="undefined"?undefined:["video/webm","video/mp4"].find(x=>MediaRecorder.isTypeSupported(x))
   mime(choice||"")
   setPhase("live")
   say("Live · "+v.videoWidth+" × "+v.videoHeight+" · "+(cam.getAudioTracks().length?"Microphone on":"Audio off"))
  }catch{
   if(token!==session.current)return
   reset();warn("Cannot open this camera. Check permission, webcam mode and the selected input. If the microphone is unavailable, try video only.")
  }
 }
 function record(){
  const src=stream.current
  if(phase!=="live"||!src||!format||recorder.current)return
  const token=session.current,parts:Blob[]=[],at=Date.now(),start=performance.now()
  let size=0,overflow=false
  try{
   const rec=new MediaRecorder(src,{mimeType:format,videoBitsPerSecond:1600000})
   rec.ondataavailable=e=>{
    if(session.current!==token||!e.data.size||overflow)return
    size+=e.data.size
    if(size>importBytes){overflow=true;stop("Clip too large.");return}
    parts.push(e.data)
    if(size>=importBytes-1_000_000)stop("Stopped at the pilot size limit.")
   }
   rec.onerror=()=>{if(session.current===token){warn("Recorder interrupted. Check the saved portion.");stop("Finalising available frames.")}}
   rec.onstop=async()=>{
    if(session.current!==token)return
    disconnect();setPhase("finishing");mic(false);allow(false)
    try{
     if(overflow||!parts.length)throw Error()
     const ext=format==="video/mp4"?"mp4":"webm"
     const f=new File(parts,"TrustCloud-local-"+at+"."+ext,{type:format,lastModified:at})
     const item=await readClip(f,new AbortController().signal)
     if(session.current!==token)return
     review(item);link(URL.createObjectURL(f));setPhase("review")
     say("Local copy only · "+size.toLocaleString("en-GB")+" bytes. Save before leaving.")
    }catch{
     if(session.current===token){reset();warn("Could not prepare this recording. No verified copy exists. Try a shorter clip.")}
    }finally{if(session.current===token)recorder.current=null}
   }
   recorder.current=rec
   rec.start(500);setPhase("recording");clock(0)
   timer.current=window.setInterval(()=>{
    const ms=performance.now()-start;clock(Math.floor(ms/1000))
    if(ms>=seconds*1000)stop("Finishing local recording…")
   },100)
  }catch{reset();warn("Recording unavailable for this input. Check browser recording support.")}
 }
 function still(){
  const v=player.current
  if(!connected||!v||v.readyState<2)return
  const token=session.current,c=document.createElement("canvas")
  c.width=v.videoWidth;c.height=v.videoHeight
  const ctx=c.getContext("2d")
  if(!ctx)return
  ctx.drawImage(v,0,0)
  c.toBlob(blob=>{if(blob&&stream.current&&token===session.current&&!document.hidden)save(blob,"Kinseso-frame-"+Date.now()+".png")},"image/png")
 }
 return <section id="camera" className={s.desk} aria-labelledby="camera-title">
  <div className={s.head}><div><small>KINSESO / CAMERA</small><h2 id="camera-title">Record on this device</h2></div><strong><ShieldCheck size={18} aria-hidden/> Local only</strong></div>
  <p>Use a phone camera or a webcam recognised by this device. This panel cannot connect to a Wi-Fi dashcam directly. Stay parked and use a harmless scene.</p>
  <div className={s.main}>
   <div className={s.screen}>
    {idle&&<div><Camera size={44} strokeWidth={1.4} aria-hidden/><b>Preview off</b><span>Choose your settings to begin.</span></div>}
    <video ref={player} hidden={idle||phase==="opening"} aria-label="Camera workspace video" muted={phase!=="review"} controls={phase==="review"} src={url||undefined} playsInline onError={()=>{if(clip)warn("Playback unavailable. Save the file and check it before relying on it.")}}/>
    <output aria-live="polite">{notice}</output>
   </div>
   <div>
    {idle&&<>
     <label>Camera input<select value={input} onChange={e=>pick(e.target.value)}>
      <option value="">Default camera</option>
      {sources.map((x,i)=><option value={x.deviceId} key={x.deviceId}>{x.label||"Camera "+(i+1)}</option>)}
     </select></label>
     <div className={s.pair}>
      <label>Preferred height<select value={height} onChange={e=>prefer(Number(e.target.value))}>{resolutions.map(x=><option value={x} key={x}>{x}p</option>)}</select></label>
      <label>Clip length<select value={seconds} onChange={e=>duration(Number(e.target.value))}>{[4,10,20].map(x=><option value={x} key={x}>{x} seconds</option>)}</select></label>
     </div>
     <label className={s.tick}><input type="checkbox" checked={audio} onChange={e=>{mic(e.target.checked);allow(false)}}/> Include microphone sound</label>
     <label className={s.tick}><input type="checkbox" checked={permission} onChange={e=>allow(e.target.checked)}/> I have permission to capture this scene{audio?" and its audio":""}.</label>
     <button type="button" disabled={!permission} onClick={connect}><Camera size={18} aria-hidden/> Open camera</button>
     <p>More inputs appear after permission. Close the preview to change cameras.</p>
    </>}
    {phase==="opening"&&<button type="button" onClick={reset}>Cancel connection</button>}
    {phase==="live"&&(format?<button type="button" onClick={record}><Video size={19} aria-hidden/> Record {seconds} seconds</button>:<p>Recording unavailable in this browser. You can still save a picture.</p>)}
    {phase==="recording"&&<><b>Recording · {elapsed} of {seconds} s</b><button type="button" className={s.stop} onClick={()=>stop("Finalising local recording…")}>Stop recording</button></>}
    {connected&&<>
     <button type="button" onClick={still}>Save a photo</button>
     {typeof document!=="undefined"&&document.fullscreenEnabled&&<button type="button" onClick={()=>void player.current?.requestFullscreen().catch(()=>warn("Full screen unavailable."))}>Full screen preview</button>}
     {phase==="live"&&<button type="button" onClick={reset}>Close camera</button>}
    </>}
    {phase==="finishing"&&<p>Checking the local recording…</p>}
    {clip&&phase==="review"&&<>
     <b>Original file · SHA-256</b><code>{clip.sha256}</code>
     <button type="button" onClick={()=>save(clip.file,clip.file.name)}>Save original video</button>
     {queue?<><button type="button" disabled={busy} onClick={()=>queue(clip.file)}>Queue original for my Vault</button>
      <p>{busy?"Check the current selection below.":"Queue the original, then confirm permission and start backup below."} Keep your local copy until the receipt and playback checks pass.</p></>:<p>For cloud backup, save the video and select it in the <a href="/trust/app/evidence#import" target="_blank" rel="noreferrer">Vault</a>. Wait for verification. A local video alone is vulnerable to device loss.</p>}
     {confirm?<><p>Any unsaved copy will be lost.</p><button type="button" className={s.stop} onClick={reset}>Discard local copy</button><button type="button" onClick={()=>discard(false)}>Keep reviewing</button></>:<button type="button" onClick={()=>discard(true)}>Clear and start again</button>}
    </>}
    {error&&<p role="alert">{error}</p>}
   </div>
  </div>
 </section>
}
