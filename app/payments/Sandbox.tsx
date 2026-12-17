"use client"
import {useState} from "react"
import {monthlyPence} from "../lib/subscription-summary"
const methods={paypal:"PayPal",gocardless:"GoCardless"}
const tiers={essential:"Personal",professional:"Professional",premium:"Business"}
const messages={
 approval:"Open the test approval page, then return here and check again.",
 pending:"Waiting for approval or bank confirmation. Check again later.",
 active:"The test subscription is active. This does not confirm a collected payment or a renewal.",
 stopped:"The test is no longer active. Review it in the provider’s sandbox."
}
type Method=keyof typeof methods
type Result={stage:keyof typeof messages;url?:string}
export default function Sandbox({ready}:{ready:Record<Method,boolean>}){
 const [method,choose]=useState<Method>("paypal")
 const [tier,plan]=useState<keyof typeof tiers>("essential")
 const [result,show]=useState<Result|null>(null)
 const [busy,wait]=useState(false)
 const [error,warn]=useState("")
 function clear(){show(null);warn("")}
 async function run(){
  if(busy)return
  clear();wait(true)
  try{
   const r=await fetch("/api/v1/gateway-sandbox",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({method,tier})})
   const res=await r.json()
   if(!r.ok)warn(res.error||"Check unavailable.")
   else show(res)
  }catch{warn("Connection lost. Check the provider before trying again.")}
  finally{wait(false)}
 }
 return <section id="sandbox" className="space-y-4 rounded-2xl border border-teal-600 bg-slate-900 p-5 text-white">
  <p className="text-xs font-bold tracking-widest text-teal-200">ADMINISTRATOR · SANDBOX</p>
  <h2 className="text-xl font-semibold">Test a subscription</h2>
  <p>Use a sandbox buyer and fictional bank details only. Tests are separate for each provider and plan. No real payment or change to account access.</p>
  <fieldset disabled={busy} className="flex flex-wrap gap-3">
   {(Object.keys(methods) as Method[]).map(k=><button key={k} type="button" aria-pressed={method===k} onClick={()=>{clear();choose(k)}}
    className={"rounded-xl p-3 font-semibold "+(method===k?"bg-teal-200 text-slate-950":"border border-slate-500")}>{methods[k]}</button>)}
  </fieldset>
  <label className="block">Monthly test price
   <select disabled={busy} className="mt-2 block max-w-full rounded-xl bg-slate-800 p-3 text-white" value={tier} onChange={e=>{clear();plan(e.target.value as keyof typeof tiers)}}>
    {(Object.keys(tiers) as (keyof typeof tiers)[]).map(k=><option key={k} value={k}>{tiers[k]} · £{(monthlyPence[k]/100).toFixed(2)}</option>)}
   </select></label>
  <p>{method==="paypal"?"Approve a recurring test payment using a PayPal sandbox buyer.":"Approve a Bacs Direct Debit mandate in the sandbox. Checking again after the mandate becomes active creates the monthly test subscription."}</p>
  {ready[method]?<button className="rounded-xl bg-teal-200 p-3 font-bold text-slate-950" disabled={busy} onClick={run}>
   {busy?"Checking…":"Start or check "+methods[method]+" test"}</button>:<p role="status">Connect {methods[method]} sandbox credentials in the preview environment to start.</p>}
  {error&&<p role="alert">{error}</p>}
  {result&&<div role="status"><p>{messages[result.stage]}</p>
    {result.stage==="approval"&&result.url&&<a href={result.url} target="_blank" rel="noreferrer" className="text-teal-200 underline">Open {methods[method]} sandbox ↗</a>}</div>}
 </section>
}
