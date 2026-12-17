"use client"
import {useState,useRef} from "react"
import {reconcile} from "../lib/pilot-costs.cjs"

export default function PilotCosts(){
 const [notice,show]=useState("")
 const sequence=useRef(0)
 async function check(file?:File){
  const n=++sequence.current
  show("")
  if(!file)return
  try{
   if(file.size>1000000)throw Error()
   const {report,project,through,pendingUSD}=JSON.parse(await file.text())
   if(n!==sequence.current)return
   if(through>Math.floor(Date.now()/1000))throw Error()
   const result=reconcile(report,project,through,pendingUSD)
   const usd=(v:string)=>"$"+(Number(v)/1000000).toFixed(6)
   show("Reported through "+new Date(through*1000).toISOString()+" · Posted "+usd(result.postedMicrosUSD)+
    " · Conservative headroom at that cutoff "+usd(result.conservativeHeadroomMicrosUSD)+
    ". Verify the source and all later charges. Paid testing remains closed.")
  }catch{if(n===sequence.current)show("Incomplete cost evidence. Check project, dates, currency and pending amount. Paid testing remains closed.")}
 }
 return <details className="mx-auto my-4 max-w-6xl rounded-2xl bg-slate-900 p-5 text-slate-100">
  <summary className="cursor-pointer text-xl font-bold">Creative Pilot cost check</summary>
  <p className="my-3">Review a project-specific USD Costs report from 14 December 2026 UTC. This browser reads the file locally. Never include API keys. The $1 testing cap is separate from the organisation budget.</p>
  <p>Use a JSON file up to 1 MB with report (complete daily Costs response grouped by project), project (project ID), through (exclusive UTC epoch seconds) and pendingUSD (numeric upper bound for unsettled costs). Missing days or mixed projects are rejected.</p>
  <label className="block my-3">Local cost file<input type="file" accept=".json,application/json" className="block w-full" onChange={e=>{void check(e.target.files?.[0]);e.target.value=""}}/></label>
  <p role="status">{notice}</p>
  <button type="button" className="mt-2 rounded-lg bg-slate-700 px-3 py-2" onClick={()=>void check()}>Clear cost result</button>
 </details>
}
