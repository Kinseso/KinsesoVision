"use client"

import {useCallback,useEffect,useRef,useState} from "react"
import {ArrowUpRight,CheckCircle2,Clock3,Landmark} from "lucide-react"
import type {CheckoutStage} from "../lib/member-bacs"

const copy={
 invited:["Try Direct Debit","Use fictional details on the GoCardless sandbox form. You’ll return here to check the result."],
 pending:["Approval pending","GoCardless is waiting for the test form. You can return to the form or close this test."],
 approved:["Details approved","GoCardless confirmed the test details. The mandate is awaiting setup."],
 fulfilled:["Test mandate created","GoCardless confirmed your test mandate. Your TrustCloud plan is unchanged."],
 closed:["Test closed","No further approval is needed. Your TrustCloud plan is unchanged."]
} as const
type Action="status"|"start"|"close"
export default function CustomerDebit({step}:{step:"return"|"exit"|null}){
 const [stage,show]=useState<CheckoutStage>(),[busy,wait]=useState(true),[error,warn]=useState("")
 const active=useRef(false)
 const run=useCallback(async(action:Action)=>{
  if(active.current)return
  active.current=true;wait(true);warn("")
  try{
    const r=await fetch("/api/v1/gateway-sandbox/customer",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({action}),cache:"no-store",redirect:"error"})
    if(!r.ok){
      if(r.status===429)return warn("Wait 15 minutes before checking again.")
      if(r.status===403)return warn("Sign in with the invited test account and check that the invitation is still valid.")
      throw Error()
    }
    const data=await r.json()
    if(!Object.hasOwn(copy,data.stage))throw Error()
    show(data.stage)
    if(data.url&&action==="start"&&data.stage==="pending")window.location.assign(data.url)
  }catch{warn("We couldn’t verify the test. Check the status before trying again.")}
  finally{active.current=false;wait(false)}
 },[])
 useEffect(()=>{void run("status")},[run])
 const Icon=!stage||stage==="pending"?Clock3:stage==="invited"?Landmark:CheckCircle2
 const start=stage==="invited"||stage==="pending"
 return <section id="direct-debit" aria-label="Direct Debit checkout" className="rounded-2xl border border-teal-700 bg-slate-950 text-white p-5 sm:p-7 space-y-5">
  <div className="flex gap-2 items-center text-sm font-semibold text-teal-200"><Landmark size={18} aria-hidden/>GoCardless · Sandbox</div>
  {step&&stage!=="closed"&&<p className="text-sm text-slate-300">{step==="return"?"Back from GoCardless":"You left the test form"}</p>}
  <div role="status" aria-live="polite" className="space-y-2">
   <h2 className="flex items-center gap-2 text-xl font-semibold"><Icon size={22} className="text-teal-200 shrink-0" aria-hidden/>
    {stage?copy[stage][0]:busy?"Checking test status…":"Status unavailable"}</h2>
   {stage&&<p className="text-slate-200">{copy[stage][1]}</p>}
  </div>
  <p className="rounded-lg bg-slate-900 px-4 py-3 text-sm text-slate-200">No money will be taken. This test does not start a subscription.</p>
  {error&&<p role="alert" className="text-amber-200">{error}</p>}
  {stage!=="closed"&&<div className="flex flex-wrap gap-3">
   {start&&!error&&<button disabled={busy} type="button" onClick={()=>void run("start")}
    className="rounded-lg inline-flex items-center gap-2 bg-teal-200 text-slate-950 font-semibold px-4 py-3 disabled:opacity-50">
    {stage==="pending"?"Resume test form":"Open test form"}<ArrowUpRight size={17} aria-hidden/></button>}
   {(stage!=="invited"||error)&&<button type="button" className="rounded-lg border border-slate-500 px-4 py-3" disabled={busy} onClick={()=>void run("status")}>Check status</button>}
   {stage&&stage!=="invited"&&!error&&<button type="button" disabled={busy} onClick={()=>void run("close")} className="underline underline-offset-4 px-3 py-3">Close test</button>}
  </div>}
 </section>
}
