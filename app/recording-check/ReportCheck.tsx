"use client"
import {useState} from "react"
import {verifyReport} from "../../trust/lib/case-receipt"

export default function ReportCheck(){
 const [status,set]=useState(""),[busy,wait]=useState(false)
 async function check(file:File){
  wait(true)
  set("Checking signature…")
  try{
   if(file.size>64000){set("Choose a small JSON recording check report.");return}
   const raw=await file.text()
   let result
   try{result=JSON.parse(raw)}catch{set("Choose a JSON recording check report.");return}
   if(!result?.signature){set("No signature found. Older reports and recording bundles cannot be verified here.");return}
   const res=await fetch("/api/v1/evidence-key",{cache:"no-store"})
   if(!res.ok)throw Error()
   if(!await verifyReport(raw,(await res.json()).publicKey)){
    set("Signature could not be verified. Check the original file and issuing site. A changed signing key can also cause this.");return
   }
   set("Signature verified for case "+result.caseId+", version "+result.version+". "+result.clips.length+" clips checked on "+new Date(result.checkedUTC).toUTCString()+". "+(result.allMatched?"All fingerprints matched at that check.":"One or more clips failed that check."))
  }catch{set("Unable to retrieve the verification key. Reconnect and try again.")}
  finally{wait(false)}
 }
 return <details className="rounded-2xl border border-slate-600 bg-slate-900 p-5 space-y-3" id="report-signature">
  <summary className="font-semibold text-teal-200 cursor-pointer">Verify a signed case report</summary>
  <p>Choose a JSON report from Incidents. This browser checks the report against this site’s current public key. Your file stays on this device.</p>
  <label className="block">Signed case report
    <input type="file" accept=".json,application/json" disabled={busy} className="block w-full py-3" onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void check(file)}}/>
  </label>
  <p role="status" className="break-words text-teal-100">{status}</p>
  <p className="text-sm">A valid signature confirms the report’s origin and integrity. It cannot certify the scene, capture time or legal admissibility.</p>
 </details>
}
