"use client"

import {useState} from "react"
import {CalendarClock,CheckCircle2,Download,ShieldCheck,TriangleAlert} from "lucide-react"
import {api} from "./site"
import type {Incident} from "./CaseReview"
import styles from "./CaseBoard.module.css"

type Row={id:string;role:string;result:string;capture?:number;sha256?:string;until?:number}
type Receipt={caseId:string;version:number;checked:number;complete:boolean;changed:boolean;days:number;canExtend:boolean;rows:Row[]}
const date=(t:number)=>new Date(t).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"})
const iso=(t?:number)=>t?new Date(t).toISOString():null

function download(r:Receipt){
 const body={
  description:"TrustCloud recording check. This unsigned report contains no footage and does not establish when or where a scene occurred.",
  caseId:r.caseId,version:r.version,checkedUTC:iso(r.checked),allMatched:r.complete,retentionExtended:r.changed,
  clips:r.rows.map(x=>({id:x.id,role:x.role,result:x.result,captureUTC:iso(x.capture),expiryUTC:iso(x.until),sha256:x.sha256??null}))
 }
 const link=document.createElement("a")
 link.href=URL.createObjectURL(new Blob([JSON.stringify(body,null,2)],{type:"application/json"}))
 link.download="trustcloud-check-"+r.caseId+"-v"+r.version+".json"
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}

export default function CaseRetention({item,clips,dirty,onChecked}:{
 item:Incident;clips:{id:string;until:number}[];dirty:boolean;onChecked:(rows:Row[])=>void
}){
 const [receipt,set]=useState<Receipt>()
 const [busy,wait]=useState(false)
 const [error,warn]=useState("")
 const ids=[item.clip,...(item.context??[]).map(x=>x.id)]
 const known=ids.map(id=>clips.find(c=>c.id===id)?.until)
 const earliest=known.every(x=>!!x)?Math.min(...known as number[]):null
 async function run(action:"check"|"keep"){
  if(busy||dirty)return
  wait(true);warn("")
  try{
   const result:Receipt=await api("incidents/"+item.id+"/retention",{rev:item.rev,action})
   if(result.caseId!==item.id||result.version!==item.rev+1)throw Error("Reload this case and check it again.")
   set(result)
   onChecked(result.rows)
  }catch(e){
   set(undefined)
   warn((e instanceof Error?e.message:"Could not confirm the check.")+" Refresh and check the current dates before relying on them.")
  }finally{wait(false)}
 }
 return <div className={styles.retention} role="group" aria-label="Recording retention">
  <h3><CalendarClock size={19} aria-hidden/>Recording retention</h3>
  {!receipt&&<p>{ids.length} linked {ids.length===1?"clip":"clips"} · {earliest?"First expiry "+date(earliest):"Check for current expiry dates"}</p>}
  {dirty&&<p>Save your review or reset the timeline before checking the saved case.</p>}
  <div aria-live="polite">
   {busy?<p>Checking stored files and fingerprints…</p>:receipt&&<>
    <p className={receipt.complete?styles.matched:styles.incomplete}>
      {receipt.complete?<CheckCircle2 aria-hidden size={18}/>:<TriangleAlert aria-hidden size={18}/>}
      {receipt.complete?(receipt.changed?"Retention extended":"All fingerprints matched"):"Incomplete case · no dates changed"}
    </p>
    <small>Checked {date(receipt.checked)} · Saved version {receipt.version}</small>
    <ul>{receipt.rows.map(r=><li key={r.id}>
     <div><b>{r.role} · {r.id.slice(-6)}</b><span className={r.result==="Verified"?styles.matched:styles.incomplete}>{r.result}</span></div>
     {r.until&&<small>Expiry {date(r.until)}</small>}
    </li>)}</ul>
    {!receipt.complete?<p>Check the Vault for the remaining clips and download them individually. Keep any original backups.</p>:
      receipt.days===0?<p>Your current plan allows downloads only.</p>:
      receipt.canExtend?<p>Extend all linked clips together from today. Later expiry dates stay unchanged.</p>:
      <p>The clips already have the full retention period or longer.</p>}
   </>}
  </div>
  {error&&<p role="alert">{error}</p>}
  <div className="row">
    <button type="button" disabled={busy||dirty} onClick={()=>void run("check")} className={receipt?styles.secondary:undefined}>
     <ShieldCheck size={17} aria-hidden/>{receipt?"Check again":"Check recordings"}
    </button>
    {receipt?.canExtend&&<button type="button" disabled={busy||dirty} onClick={()=>void run("keep")}>Keep {ids.length===1?"clip":"all clips"} for {receipt.days} days</button>}
    {receipt&&<button type="button" disabled={busy} className={styles.secondary} onClick={()=>download(receipt)}>
     <Download size={17} aria-hidden/>Download check report
    </button>}
  </div>
  <small>{receipt?"The private JSON report contains fingerprints and dates only. ":""}Keep a separate encrypted backup. Recordings can still expire or be deleted.</small>
 </div>
}
