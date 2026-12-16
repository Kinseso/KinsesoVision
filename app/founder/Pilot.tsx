"use client"
import {useEffect,useState} from "react"
import {spool,type Segment} from "../../trust/lib/spool"
import {recoveryCopy} from "../../trust/lib/recovery"
import {fingerprint,inspectCopy} from "../../trust/lib/check-copy"

const digest="1fe921c8dd233d537efa1809dba5d98c3886cd2196641a2f5e9bee3fe1061cc0"
const button="rounded-xl bg-teal-200 text-slate-950 font-semibold px-4 py-3 disabled:opacity-50"
const sample="/trustcloud-demo.webm"
const capture=Date.UTC(2026,0,1)
type Result={zip:Blob;sha256:string;checked:string}
async function queue(){
 // Dedicated fixed synthetic namespace. Never enumerate or read customer databases.
 return spool("demo:founder","fixture:v1")
}
async function validate(item?:Segment){
 if(item?.capture!==capture||item.data.size!==20523||await fingerprint(item.data)!==digest)throw Error()
 return item
}
function download(blob:Blob,name:string){
 const url=URL.createObjectURL(blob),a=document.createElement("a")
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
export default function Pilot(){
 const [pending,set]=useState(false),[busy,lock]=useState(true),[error,warn]=useState(false)
 const [result,finish]=useState<Result>(),[tamper,flag]=useState(false)
 async function run(step:"stage"|"verify"|"clear"){
  lock(true);warn(false);finish(undefined);flag(false)
  try{
   const db=await queue()
   try{
    if(step==="clear"){
     const staged=(await db.all()).find(x=>x.capture===capture)
     if(staged&&!await db.remove(staged))throw Error()
     set(false);return
    }
    if(step==="stage"){
     const response=await fetch(sample,{credentials:"omit",redirect:"error"})
     if(!response.ok)throw Error()
     await db.add(await validate({capture,motion:0,data:await response.blob()}))
    }
    const row=(await db.all()).find(x=>x.capture===capture)
    const clip=await validate(row)
    set(true)
    if(step==="verify"){
     const zip=await recoveryCopy(clip)
     const report=await inspectCopy(zip)
     if(report.clips[0].sha256!==digest)throw Error()
     const changed=new Uint8Array(await zip.arrayBuffer())
     changed[60]^=1
     let rejected=false
     try{await inspectCopy(new Blob([changed]))}catch{rejected=true}
     if(!rejected)throw Error()
     flag(true);finish({zip,sha256:report.sha256,checked:new Date().toISOString()})
    }
   }finally{db.close()}
  }catch{warn(true)}finally{lock(false)}
 }
 useEffect(()=>{
  let current=true
  async function recover(){
   const db=await queue()
   try{
    const row=(await db.all()).find(x=>x.capture===capture)
    if(row)await validate(row)
    if(current)set(Boolean(row))
   }finally{db.close()}
  }
  void recover().catch(()=>{if(current)warn(true)}).finally(()=>{if(current)lock(false)})
  return ()=>{current=false}
 },[])
 return <section id="pilot" className="scroll-mt-24 rounded-3xl border border-teal-800 bg-slate-900 p-5 md:p-8 space-y-5">
  <p className="text-teal-200 font-semibold">TRUSTCLOUD · INTERACTIVE TEST</p>
  <h2 className="font-bold text-3xl">Can a pending clip survive a reload?</h2>
  <p>Simulate a connection loss by holding a two-second test pattern in this browser’s recording queue. No upload is attempted. The queue, ZIP writer and integrity checks use the same code as the recording tools.</p>
  <div className="grid md:grid-cols-2 gap-6 items-start">
   <div><video controls playsInline muted preload="none" aria-label="Synthetic test pattern" className="w-full aspect-video rounded-2xl bg-black" src={sample}/>
    <p className="mt-2 text-sm text-slate-300">Synthetic WebM · 20,523 bytes · fixed example timestamp</p>
   </div>
   <div className="min-w-0 space-y-3">
    <p>1. Save the sample locally.</p>
    <p>2. Reload the page to reopen the queue.</p>
    <p>3. Check the original and a copy with one altered byte.</p>
    <div className="flex flex-wrap gap-3">
     {!pending?<button className={button} disabled={busy} onClick={()=>run("stage")}>Save test clip</button>:<>
      <button className="border rounded-xl px-4 py-3" disabled={busy} onClick={()=>location.reload()}>Reload test</button>
      <button className={button} disabled={busy} onClick={()=>run("verify")}>Run integrity checks</button></>}
     {(pending||error)&&<button disabled={busy} className="underline py-3" onClick={()=>run("clear")}>Clear test clip</button>}
    </div>
    <p role="status" className="text-teal-200">{busy?"Checking local storage…":error?"Unable to complete the check. Allow browser storage, clear the test clip and retry online.":result&&tamper?"Original matched. Altered copy rejected.":pending?"Test clip available in local storage.":"Ready for a new test."}</p>
   </div>
  </div>
  {result&&tamper&&<div className="rounded-xl p-4 bg-slate-950 space-y-3">
   <p>ZIP fingerprint · SHA-256</p><code className="block break-all text-teal-200">{result.sha256}</code>
   <div className="flex flex-wrap gap-4">
    <button className={button} onClick={()=>download(result.zip,"synthetic-test.zip")}>Download sample ZIP</button>
    <button className="underline py-3" onClick={()=>download(new Blob([JSON.stringify({scope:"Browser-only synthetic test. No physical camera or remote storage.",checkedUTC:result.checked,sampleSHA256:digest,zipSHA256:result.sha256,alteredCopyRejected:true},null,2)],{type:"application/json"}),"synthetic-test.json")}>Download test report</button>
    <a className="underline py-3" href="/recording-check">Check the saved ZIP separately</a>
   </div>
  </div>}
  <p className="text-sm text-slate-300">This test checks local persistence and byte integrity. It cannot prove who recorded a clip or whether it reached a server. If the device is lost before upload, a local copy on that device may be lost too.</p>
 </section>
}
