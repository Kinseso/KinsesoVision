"use client"
import {useState,useRef,useEffect} from "react"
import ReportCheck from "./ReportCheck"
import Timeline from "./Timeline"
import ProtectCopy from "../../trust/app/ProtectCopy"
import {protectCopy,isProtected,unlockCopy,maxProtectedBytes} from "../../trust/lib/protected-copy"
import {inspectCopy,type CheckedClip,type CaseSummary} from "../../trust/lib/check-copy"

const sample="0ab45040fca6a2012cadf960b8b29200cc6f1220be85c810feee7691a6dc4178"
function download(blob:Blob,filename:string){
 const a=document.createElement("a")
 a.href=URL.createObjectURL(blob);a.download=filename;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
type Report=Awaited<ReturnType<typeof inspectCopy>>
const button="min-h-11 rounded-xl bg-teal-300 text-slate-950 px-4 py-2 font-semibold disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"

export default function Check(){
 const [expected,edit]=useState("")
 const training="c94b3dbc265746dc506b94a134bd1caac506e92683778630519446c194d91b94"
 const [clips,sequence]=useState<CheckedClip[]>([])
 const [details,describe]=useState<CaseSummary>()
 const [locked,hold]=useState<File>()
 const [verified,retain]=useState<Blob>()
 const pass=useRef<HTMLInputElement>(null)
 useEffect(()=>{
   if(location.hash==="#training-case")edit(training)
   if(location.hash==="#timeline")void read(undefined,true)
   function clear(){
     edit("")
     void read()
   }
   window.addEventListener("pagehide",clear)
   return ()=>{++version.current;window.removeEventListener("pagehide",clear)}
 },[])
 const [report,set]=useState<Report>()
 const [error,warn]=useState("")
 const [loading,busy]=useState(false)
 const version=useRef(0)
 const wanted=expected.trim().toLowerCase()
 const valid=!wanted||/^[a-f0-9]{64}$/.test(wanted)
 const mismatch=report&&wanted&&wanted!==report.sha256
 const playable=clips.length>0 && valid && !!wanted && !mismatch
 async function read(file?:File,example=false,phrase?:string){
  const id=++version.current
  if(pass.current)pass.current.value=""
  set(undefined);warn("");sequence([]);describe(undefined);retain(undefined)
  hold(phrase===undefined?undefined:file)
  busy(Boolean(file)||example)
  if(!file&&!example)return
  try{
   let data:Blob|undefined=file
   if(example){
    edit(sample)
    const res=await fetch("/trustcloud/practice-timeline.zip",{credentials:"same-origin",redirect:"error"})
    if(!res.ok)throw Error()
    data=await res.blob()
   }else if(file){
    if(file.size>maxProtectedBytes)throw Error()
    if(phrase!==undefined){
     data=await unlockCopy(file,phrase)
    }else if(await isProtected(file)){
     if(version.current===id)hold(file)
     return
    }
   }
   if(!data)return
   let checked:CheckedClip[]=[]
   let summary:CaseSummary|undefined
   const result=await inspectCopy(data,(rows,item)=>{checked=rows;summary=item})
   if(example && result.sha256!==sample)throw Error()
   if(version.current===id){
    set(result);sequence(checked);describe(summary);retain(data)
   }
  }catch{
   if(version.current===id)warn(phrase!==undefined?"Unable to unlock and verify this file. Check the passphrase and the original copy.":
    example?"Could not verify the practice ZIP. Check your connection and try the sample again.":"Check failed. Choose an original, unchanged Kinseso recording ZIP or encrypted backup. Keep your existing files.")
  }finally{if(version.current===id)busy(false)}
 }
 async function encrypt(phrase:string){
  if(!verified||loading||mismatch||!valid)return false
  const id=++version.current
  busy(true)
  try{
    const copy=await protectCopy(verified,phrase)
    if(version.current!==id)return false
    download(copy,"TrustCloud-backup.ktc")
    return true
  }finally{if(version.current===id)busy(false)}
 }
 function relock(){
   if(locked)void read(locked)
 }
 function save(data:Report){
  const text=JSON.stringify({scope:"Local integrity only. Origin and cloud upload unverified.",checkedUTC:new Date().toISOString(),
   comparison:wanted?"matched separately supplied fingerprint":"no comparison supplied",...data},null,2)
  download(new Blob([text],{type:"application/json"}),"local-recording-check.json")
 }
 return <main className={"mx-auto px-4 py-10 pb-32 text-slate-100 space-y-5 "+(playable?"max-w-6xl":"max-w-3xl")}>
  <p className="font-semibold text-teal-300">TRUSTCLOUD · LOCAL CHECK</p>
  <h1 className="text-3xl font-bold">Check a recording backup</h1>
  <p>Choose a recording ZIP or encrypted TrustCloud file (.ktc). Your file and passphrase stay on this device. You can go offline once this page loads.</p>
  {playable && details && <Timeline clips={clips} details={details} example={report?.sha256===sample} lock={locked?relock:undefined}/>}
  {!locked && !report && <button type="button" className="text-teal-200 underline py-2" disabled={loading} onClick={()=>void read(undefined,true)}>Try a three-clip sample</button>}
  <section className="rounded-2xl bg-slate-900 p-5 space-y-4 border border-slate-600">
   {expected===training&&<p className="text-teal-200">The training case fingerprint is filled in. Select the downloaded training ZIP below. Clear the check before choosing a different file.</p>}
   <label className="block">Saved ZIP fingerprint (optional)
    <input type="text" autoComplete="off" spellCheck={false} value={expected} disabled={loading} aria-invalid={!valid}
     className="mt-2 block w-full min-w-0 rounded-lg border border-slate-500 bg-slate-950 p-3 font-mono text-sm"
     placeholder="64 hexadecimal characters" onChange={e=>edit(e.target.value)}/>
   </label>
   {!valid&&<p role="alert">Enter 64 SHA-256 hexadecimal characters or leave the field empty.</p>}
   <label className="block">Single or grouped recording ZIP or encrypted .ktc file
    <input type="file" accept=".zip,application/zip,.ktc,application/octet-stream" disabled={loading} className="mt-2 block w-full min-w-0 text-sm file:rounded-lg file:bg-slate-700 file:px-3 file:py-3 file:text-white"
     onChange={e=>{void read(e.target.files?.[0]);e.target.value=""}}/>
   </label>
   <p className="text-sm text-slate-300">Up to 40 clips and 16 MB of recording data. Repacked or edited archives are unsupported.</p>
   {locked && !report && <div className="p-4 space-y-3 border border-teal-700 rounded-xl bg-teal-950">
     <label className="block">File passphrase
       <input ref={pass} type="password" autoComplete="off" disabled={loading} maxLength={256}
         className="mt-2 w-full p-3 rounded-xl bg-slate-950 border border-slate-500"
         onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing)void read(locked,false,e.currentTarget.value)}}/>
     </label>
     <p className="text-sm">Use the passphrase chosen at export. Keep your account password private.</p>
     <button type="button" className={button} disabled={loading}
       onClick={()=>void read(locked,false,pass.current?.value??"")}>Unlock and check</button>
   </div>}
   {locked && report && <div className="flex flex-wrap items-center gap-3">
    <p className="text-teal-200">Decrypted on this device</p>
    <button type="button" onClick={relock} className="underline py-2">Lock file</button>
   </div>}
   <div role="status" aria-live="polite">
    {loading?"Processing on this device…":error||(!report?"":!valid?"Fix the fingerprint to finish.":mismatch?"Fingerprint mismatch. Keep both copies and investigate before relying on this file.":wanted?"ZIP fingerprint and all clip checksums match.":"All clip checksums match the included manifest. No separate fingerprint supplied.")}
   </div>
   {clips.length>0 && !wanted && <p>Enter the ZIP fingerprint you saved separately to unlock local timeline playback.</p>}
   {report&&<div className="space-y-3">
    <strong>{report.clips.length} {report.clips.length===1?"clip":"clips"} · {report.bytes.toLocaleString()} bytes</strong>
    {report.caseSHA256&&<><p>Case file checksum matches · SHA-256</p><code className="block break-all text-sm text-teal-200">{report.caseSHA256}</code></>}
    <p>Calculated ZIP SHA-256</p><code className="block break-all text-sm text-teal-200">{report.sha256}</code>
    <details><summary className="cursor-pointer py-2">{report.clips.some(clip=>clip.timeSource)?"Recording dates and clip checksums":"Capture times and clip checksums"}</summary>
     <ol>{report.clips.map((clip,i)=><li className="border-t border-slate-600 py-3" key={clip.file}>
      {i+1}. {clip.main?"Main · ":""}{clip.timeSource?"File modified · ":""}<time dateTime={clip.captureUTC}>{clip.captureUTC}</time> · {clip.bytes.toLocaleString()} bytes
      <code className="block break-all text-sm">{clip.sha256}</code></li>)}</ol>
    </details>
    {!locked && valid && !mismatch && <ProtectCopy dark busy={loading} save={encrypt}/>}
    {locked && verified && valid && !!wanted && !mismatch &&
     <details><summary className="cursor-pointer py-2 text-teal-200">Restore the original ZIP</summary>
      <p>This will save an unencrypted copy, including any case notes. Only save it to a private location.</p>
      <button type="button" className="underline py-3" onClick={()=>download(verified,"TrustCloud-restored.zip")}>Save unencrypted ZIP</button>
     </details>}
    <button className={button} disabled={loading||!valid||Boolean(mismatch)} onClick={()=>save(report)}>Download check report</button>
   </div>}
   <button className="min-h-11 underline" onClick={()=>{edit("");void read()}}>Clear check</button>
  </section>
  <ReportCheck/>
  <p>A matching manifest cannot prove who recorded the clips, when they were recorded or whether they reached the cloud. Compare against a fingerprint kept separately. Keep the queue until upload is confirmed.</p>
  <a className="inline-block underline text-teal-200" href="/trust/app/live">Return to recording</a>
 </main>
}
