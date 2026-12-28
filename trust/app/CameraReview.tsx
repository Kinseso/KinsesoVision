"use client"
import {useEffect,useRef,useState} from "react"
import {Camera,ScanLine} from "lucide-react"
import {views,readClip,reviewLimit,notes,setPoint,type Review,type View} from "../lib/camera-review"
import {extensions,formats} from "../lib/video-files"
import MjpegPlayer,{type Controls} from "./MjpegPlayer"
import {excerpt} from "../lib/avi-excerpt"
import AngleReview from "./AngleReview"
import CopyCheck from "./CopyCheck"
import {routes} from "../lib/camera-adapters"
import s from "./CameraReview.module.css"

function download(data:Blob,name:string){
 const a=document.createElement("a"),url=URL.createObjectURL(data)
 a.href=url;a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(url),30000)
}
type Props={queue?:(files:File[])=>void;busy?:boolean;onOpen?:()=>void;insideVault?:boolean}
function Inspection({queue,busy,insideVault}:Props){
 const [clips,setClips]=useState<Review[]>([])
 const [selected,select]=useState(0)
 const [working,check]=useState(false)
 const [feedback,say]=useState("")
 const [warnings,report]=useState<string[]>([])
 const [src,setSrc]=useState("")
 const [duration,ready]=useState(0)
 const [failed,fail]=useState(false)
 const [online,connection]=useState(true)
 const [dimensions,describe]=useState("")
 const player=useRef<HTMLVideoElement>(null),avi=useRef<Controls>(null)
 const request=useRef<AbortController|null>(null)
 const stage=useRef<HTMLDivElement>(null)
 const clip=clips[selected],file=clip?.file,ext=clip?.ext
 function empty(){
  request.current?.abort();request.current=null
  select(0);setClips([]);say("");report([]);check(false)
 }
 useEffect(()=>{
  const update=()=>connection(navigator.onLine)
  update()
  window.addEventListener("online",update);window.addEventListener("offline",update)
  window.addEventListener("pagehide",empty)
  return ()=>{
   request.current?.abort()
   window.removeEventListener("online",update);window.removeEventListener("offline",update)
   window.removeEventListener("pagehide",empty)
  }
 },[])
 useEffect(()=>{
  ready(0);fail(false);describe("")
  if(!file||ext==="avi"){setSrc("");return}
  const url=URL.createObjectURL(file.slice(0,file.size,formats[ext]))
  setSrc(url)
  return ()=>URL.revokeObjectURL(url)
 },[file,ext])
 async function open(files:File[]){
  if(!files.length)return
  if(files.length>reviewLimit){say("Choose up to four sample files at once. Your selection has not changed.");return}
  empty()
  const controller=new AbortController()
  request.current=controller;check(true)
  const batch:Review[]=[],issues:string[]=[]
  for(const [i,f] of files.entries()){
   say("Checking file "+(i+1)+" of "+files.length+" on this device…")
   try{
    const item=await readClip(f,controller.signal)
    if(batch.some(c=>c.sha256===item.sha256))issues.push("File "+(i+1)+" has the same bytes as another clip. Included once.")
    else batch.push(item)
   }catch(error){
    if(controller.signal.aborted)return
    issues.push("File "+(i+1)+". "+(error instanceof Error&&error.constructor===Error?error.message:"Cannot read or fingerprint this file. Keep the original."))
   }
   if(controller.signal.aborted)return
  }
  setClips(batch);check(false);report(issues);say(batch.length+" local checks complete. No upload made.")
 }
 function edit(next:Review){setClips(clips.map((c,i)=>i===selected?next:c));say("")}
 function position(){return ext==="avi"?avi.current:player.current}
 function mark(key:"from"|"to"){
  const p=position()
  if(!p)return
  p.pause()
  try{edit(setPoint(clip,key,p.currentTime,duration))}catch{say("Choose an end after the start or reset both marks.")}
 }
 function saveFrame(){
  const v=player.current
  const source=ext==="avi"?stage.current?.querySelector("img"):v
  const p=position()
  if(!source||!p)return
  p.pause()
  const w=source instanceof HTMLImageElement?source.naturalWidth:source.videoWidth
  const h=source instanceof HTMLImageElement?source.naturalHeight:source.videoHeight
  try{
   if(!w||!h||w*h>9000000)throw Error()
   const canvas=document.createElement("canvas")
   canvas.width=w;canvas.height=h
   const ctx=canvas.getContext("2d")
   if(!ctx)throw Error()
   ctx.drawImage(source,0,0)
   const at=Math.round(p.currentTime*1000)
   canvas.toBlob(data=>{
    if(data)download(data,"review-"+clip.sha256.slice(0,12)+"-"+at+"ms.png")
    else say("No frame available yet.")
   },"image/png")
  }catch{say("Could not save that frame. Use a compatible player.")}
 }
 async function trim(){
  const image=stage.current?.querySelector("img")
  if(!image?.naturalWidth||!file||clip.from==null||clip.to==null)return
  const signal=request.current?.signal
  try{
   const raw=await file.arrayBuffer()
   if(signal?.aborted||!image.isConnected)return
   const copy=excerpt(raw,clip.from,clip.to,image.naturalWidth,image.naturalHeight)
   download(copy,"Kinseso-silent-excerpt-"+clip.from+"-"+clip.to+".avi")
   say("Silent derivative requested. Keep the original and the review notes separately.")
  }catch{if(!signal?.aborted)say("Cannot export these frames. Try a shorter range. Keep the original.")}
 }
 function jump(ms:number){
  const p=position()
  if(p){p.pause();p.currentTime=ms/1000}
 }
 return <div className={s.inside}>
  <ol>
   <li><b>Park safely.</b> Record a short test with permission. Stop recording, wait for the file to finish saving and power down before removing the card.</li>
   <li>Use a card reader on your phone or computer. Select the original video files below. No companion app is needed for card import.</li>
   <li>Keep the originals. Eject the card safely after reading, reinsert it with power off and check that recording resumes before driving.</li>
  </ol>
  <p>This checks selected files only. Direct GPLUSPR Wi-Fi control is unavailable, including for candidate W6, W6N and W6S units.</p>
  <details className={s.routes}><summary>Camera compatibility and connection options</summary>
    <p>Choose a connection method. No model has passed full hardware verification yet.</p>
    {routes.map(r=><div key={r.id}><strong>{r.name}</strong><br/><b>{r.status}</b> · {r.detail}</div>)}
    <a href="/trust/app/live">Open SecureStream for a system camera</a>
  </details>
  <label className={s.picker}>Check up to four sample videos · 16 MB each
   <input type="file" aria-label="Review camera exports" multiple accept={extensions.map(x=>"."+x).join(",")+",video/*"} disabled={working||busy}
    onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value="";void open(files)}}/>
  </label>
  <p role="status">{feedback}</p>
  {warnings.map(msg=><p key={msg}>{msg}</p>)}
  {(working||!!clips.length)&&<button type="button" onClick={empty}>Clear local review</button>}
  {clip&&<>
   <div className={s.switches} role="group" aria-label="Local clips">
    {clips.map((item,i)=><button type="button" key={item.sha256} aria-pressed={i===selected} onClick={()=>{if(selected!==i){setSrc("");select(i);say("");ready(0);fail(false)}}}>{i+1} · {item.view}</button>)}
   </div>
   <div className={s.split}>
    <div ref={stage} className={s.stage}>
     {!failed&&(ext==="avi"?<MjpegPlayer adjustable key={clip.sha256} label="Local AVI" src={file} ref={avi} onReady={ready} onError={()=>fail(true)}/>:
      src&&<video key={src} ref={player} src={src} controls playsInline preload="metadata" aria-label="Local camera playback"
       onError={()=>fail(true)} onLoadedMetadata={e=>{const v=e.currentTarget;ready(v.duration);describe(v.videoWidth+" × "+v.videoHeight)}}/>)}
     {failed?<p>Preview unavailable for this codec. A matching file header does not prove a clip will play. Check the original with the camera or a compatible player.</p>:
      duration>0&&Number.isFinite(duration)&&<>
       <small>{dimensions||"Motion JPEG · silent preview"} · {duration.toFixed(2)} s</small>
       <div className={s.actions}>
        <button type="button" onClick={()=>mark("from")}>Mark start</button>
        <button type="button" onClick={()=>mark("to")}>Mark end</button>
        <button type="button" onClick={saveFrame}>Save frame as PNG</button>
       </div>
       <div className={s.actions}>
        {clip.from!=null&&<button type="button" onClick={()=>jump(clip.from!)}>Start · {(clip.from/1000).toFixed(2)} s</button>}
        {clip.to!=null&&<button type="button" onClick={()=>jump(clip.to!)}>End · {(clip.to/1000).toFixed(2)} s</button>}
        {(clip.from!=null||clip.to!=null)&&<button type="button" onClick={()=>edit({...clip,from:undefined,to:undefined})}>Reset marks</button>}
       </div>
       {ext==="avi"&&<div><button type="button" disabled={clip.from==null||clip.to==null} onClick={trim}>Save silent AVI excerpt</button>
        <p>Includes both marked frames. The copy may contain sensitive details. It stays separate from the original.</p></div>}
       <small>Marks are offsets in this file, not times of day. Screenshots are derivatives. They do not replace the source.</small>
      </>}
    </div>
    <div>
     <b>{file.name}</b>
     <p>{ext.toUpperCase()} · {(file.size/1e6).toFixed(2)} MB</p>
     <label>Local view label<select value={clip.view} onChange={e=>edit({...clip,view:e.target.value as View})}>{views.map(v=><option key={v}>{v}</option>)}</select></label>
     <small>SHA-256 of the selected file</small><code>{clip.sha256}</code>
     <CopyCheck key={clip.sha256} source={file} expected={clip.sha256}/>
     <p>Save the labels, hashes and marks privately. No filenames or footage are included. Closing this panel clears the review.</p>
     <button type="button" onClick={()=>download(new Blob([JSON.stringify(notes(clips),null,2)],{type:"application/json"}),"kinseso-review.json")}>Save review notes</button>
    </div>
   </div>
   {clips.length>=2&&<AngleReview key={clips.map(c=>[c.sha256,c.from,c.view].join("-")).join("_")+selected} clips={clips} selected={selected} save={download} pause={()=>position()?.pause()}/>}
   <p><strong>Local review only.</strong> A fingerprint cannot prove when a scene occurred. A clip is backed up only after the Vault confirms verification.</p>
   {!online&&<p role="alert">Your device reports it is offline. Reconnect before backing up.</p>}
   {queue?<><p>Only the complete files will enter the queue. Apply labels again in the Vault. Check the source and permissions below before starting a backup.</p>
    <button type="button" disabled={busy||!online} onClick={()=>{queue(clips.map(c=>c.file));empty()}}>Queue checked files for backup</button>
    {busy&&<small>Finish or clear the existing selection before adding files.</small>}</>:
    insideVault?<small>Uploads are unavailable for this account.</small>:<a href="/trust/app/evidence#import">Open the Vault and select the files again</a>}
  </>}
 </div>
}
export default function CameraReview(props:Props){
 const [expanded,show]=useState(false)
 return <details id="camera-check" className={s.review} onToggle={e=>{
  show(e.currentTarget.open)
  if(e.currentTarget.open)props.onOpen?.()
 }}>
  <summary><ScanLine size={22} aria-hidden/> Check dashcam files on this device <Camera size={20} aria-hidden/></summary>
  {expanded&&<Inspection {...props}/>}
 </details>
}
