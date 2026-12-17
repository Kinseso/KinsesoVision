"use client"
import {useState,useRef,useEffect} from "react"
import Timeline from "./Timeline"
import {inspectCopy,type CheckedClip} from "../../trust/lib/check-copy"

const sample="0ab45040fca6a2012cadf960b8b29200cc6f1220be85c810feee7691a6dc4178"
type Report=Awaited<ReturnType<typeof inspectCopy>>
const button="min-h-11 rounded-xl bg-teal-300 text-slate-950 px-4 py-2 font-semibold disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"

export default function Check(){
 const [expected,edit]=useState("")
 const training="c94b3dbc265746dc506b94a134bd1caac506e92683778630519446c194d91b94"
 const [clips,sequence]=useState<CheckedClip[]>([])
 useEffect(()=>{
   if(location.hash==="#training-case")edit(training)
   if(location.hash==="#timeline")void read(undefined,true)
 },[])
 const [report,set]=useState<Report>()
 const [error,warn]=useState("")
 const [loading,busy]=useState(false)
 const version=useRef(0)
 const wanted=expected.trim().toLowerCase()
 const valid=!wanted||/^[a-f0-9]{64}$/.test(wanted)
 const mismatch=report&&wanted&&wanted!==report.sha256
 const playable=clips.length>0 && valid && !!wanted && !mismatch
 async function read(file?:File,example=false){
  const id=++version.current
  set(undefined);warn("");sequence([]);busy(Boolean(file)||example)
  if(!file&&!example)return
  try{
   let data:Blob|undefined=file
   if(example){
    edit(sample)
    const res=await fetch("/trustcloud/practice-timeline.zip",{credentials:"same-origin",redirect:"error"})
    if(!res.ok)throw Error()
    data=await res.blob()
   }
   if(!data)return
   let checked:CheckedClip[]=[]
   const result=await inspectCopy(data,rows=>{checked=rows})
   if(example && result.sha256!==sample)throw Error()
   if(version.current===id){set(result);sequence(checked)}
  }catch{
   if(version.current===id)warn(example?"Could not verify the practice ZIP. Check your connection and try the sample again.":"Check failed. Choose an original, unchanged Kinseso recording ZIP. If possible, export another copy. Keep your existing files.")
  }finally{if(version.current===id)busy(false)}
 }
 function save(data:Report){
  const text=JSON.stringify({scope:"Local integrity only. Origin and cloud upload unverified.",checkedUTC:new Date().toISOString(),
   comparison:wanted?"matched separately supplied fingerprint":"no comparison supplied",...data},null,2)
  const a=document.createElement("a")
  a.href=URL.createObjectURL(new Blob([text],{type:"application/json"}))
  a.download="local-recording-check.json";a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 return <main className={"mx-auto px-4 py-10 pb-32 text-slate-100 space-y-5 "+(playable?"max-w-6xl":"max-w-3xl")}>
  <p className="font-semibold text-teal-300">TRUSTCLOUD · LOCAL CHECK</p>
  <h1 className="text-3xl font-bold">Check a recording backup</h1>
  <p>Choose the original ZIP from a case, the cloud vault or Recover pending clips. This page checks the recording bytes on your device without uploading them. It works offline once loaded.</p>
  {playable && <Timeline clips={clips} example={report?.sha256===sample}/>}
  {report?.sha256!==sample && <button type="button" className="text-teal-200 underline py-2" disabled={loading} onClick={()=>void read(undefined,true)}>Try a three-clip sample</button>}
  <section className="rounded-2xl bg-slate-900 p-5 space-y-4 border border-slate-600">
   {expected===training&&<p className="text-teal-200">The training case fingerprint is filled in. Select the downloaded training ZIP below. Clear the check before choosing a different file.</p>}
   <label className="block">Saved ZIP fingerprint (optional)
    <input type="text" autoComplete="off" spellCheck={false} value={expected} aria-invalid={!valid}
     className="mt-2 block w-full min-w-0 rounded-lg border border-slate-500 bg-slate-950 p-3 font-mono text-sm"
     placeholder="64 hexadecimal characters" onChange={e=>edit(e.target.value)}/>
   </label>
   {!valid&&<p role="alert">Enter 64 SHA-256 hexadecimal characters or leave the field empty.</p>}
   <label className="block">Single or grouped recording ZIP
    <input type="file" accept=".zip,application/zip" disabled={loading} className="mt-2 block w-full min-w-0 text-sm file:rounded-lg file:bg-slate-700 file:px-3 file:py-3 file:text-white"
     onChange={e=>{void read(e.target.files?.[0]);e.target.value=""}}/>
   </label>
   <p className="text-sm text-slate-300">Up to 40 clips and 16 MB of recording data. Repacked or edited archives are unsupported.</p>
   <div role="status" aria-live="polite">
    {loading?"Checking clip hashes and ZIP structure…":error||(!report?"":!valid?"Fix the fingerprint to finish.":mismatch?"Fingerprint mismatch. Keep both copies and investigate before relying on this file.":wanted?"ZIP fingerprint and all clip checksums match.":"All clip checksums match the included manifest. No separate fingerprint supplied.")}
   </div>
   {clips.length>0 && !wanted && <p>Enter the ZIP fingerprint you saved separately to unlock local timeline playback.</p>}
   {report&&<div className="space-y-3">
    <strong>{report.clips.length} {report.clips.length===1?"clip":"clips"} · {report.bytes.toLocaleString()} bytes</strong>
    {report.caseSHA256&&<><p>Case file checksum matches · SHA-256</p><code className="block break-all text-sm text-teal-200">{report.caseSHA256}</code></>}
    <p>Calculated ZIP SHA-256</p><code className="block break-all text-sm text-teal-200">{report.sha256}</code>
    <details><summary className="cursor-pointer py-2">Capture times and clip checksums</summary>
     <ol>{report.clips.map((clip,i)=><li className="border-t border-slate-600 py-3" key={clip.file}>
      {i+1}. {clip.main?"Main · ":""}<time dateTime={clip.captureUTC}>{clip.captureUTC}</time> · {clip.bytes.toLocaleString()} bytes
      <code className="block break-all text-sm">{clip.sha256}</code></li>)}</ol>
    </details>
    <button className={button} disabled={!valid||Boolean(mismatch)} onClick={()=>save(report)}>Download check report</button>
   </div>}
   <button className="min-h-11 underline" onClick={()=>{edit("");void read()}}>Clear check</button>
  </section>
  <p>A matching manifest cannot prove who recorded the clips, when they were recorded or whether they reached the cloud. Compare against a fingerprint kept separately. Keep the queue until upload is confirmed.</p>
  <a className="inline-block underline text-teal-200" href="/trust/app/live">Return to recording</a>
 </main>
}
