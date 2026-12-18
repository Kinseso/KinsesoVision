"use client"
import {useState} from "react"
import Review from "./Review"
import type {SandboxReturn} from "../lib/sandbox-return"
import type {Collections} from "../lib/test-collections"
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
export default function Sandbox({ready,selection}:{ready:Record<Method,boolean>;selection:SandboxReturn|null}){
 const [method,choose]=useState<Method>(selection?.method??(ready.gocardless&&!ready.paypal?"gocardless":"paypal"))
 const [tier,plan]=useState<keyof typeof tiers>(selection?.tier??"essential")
 const [result,show]=useState<Result|null>(null)
 const [counts,report]=useState<Collections|null>(null)
 const [busy,wait]=useState(false)
 const [connected,confirm]=useState(false)
 const [error,warn]=useState("")
 function clear(){confirm(false);show(null);report(null);warn("")}
 async function run(action:"trial"|"collections"|"connect"){
  if(busy)return
  clear();wait(true)
  try{
   const r=await fetch("/api/v1/gateway-sandbox",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({method,tier,action})})
   const res=await r.json()
   if(!r.ok)warn(res.error||"Check unavailable.")
   else if(action==="connect"){if(res.connected===true&&res.method===method)confirm(true);else warn("Could not verify the sandbox connection.")}
   else if(action==="collections")report(res.collections)
   else show(res)
  }catch{warn("Connection lost. Check the provider before trying again.")}
  finally{wait(false)}
 }
 return <section id="sandbox" className="space-y-4 rounded-2xl border border-teal-600 bg-slate-900 p-3 sm:p-5 text-white">
  <p className="text-xs font-bold tracking-widest text-teal-200">ADMINISTRATOR · SANDBOX</p>
  <h2 className="text-xl font-semibold">Payment checks</h2>
  {selection&&method===selection.method&&tier===selection.tier&&!result&&<div className="rounded-lg border border-teal-500 bg-slate-950 p-4 text-sm">
   <p className="font-semibold">{methods[method]} · {tiers[tier]} · {selection.step==="exit"?"Checkout closed":"Back from checkout"}</p>
   <p className="mt-2">Returning here does not confirm payment or change your plan. Review the provider status below before continuing the test.</p>
  </div>}
  <Review configured={ready.paypal||ready.gocardless} locked={busy} onRefresh={()=>report(null)}/>
  <h3 className="text-lg font-semibold">Test a subscription</h3>
  <p>Use a sandbox buyer and fictional bank details only. Tests are separate for each provider and plan. No real payment or change to account access.</p>
  <fieldset disabled={busy} className="flex flex-wrap gap-3">
   {(Object.keys(methods) as Method[]).map(k=><button key={k} type="button" aria-pressed={method===k} onClick={()=>{clear();choose(k)}}
    className={"rounded-xl p-3 font-semibold "+(method===k?"bg-teal-200 text-slate-950":"border border-slate-500")}>{methods[k]}</button>)}
  </fieldset>
  <div className="space-y-2 rounded-xl bg-slate-800 p-4">
   {ready[method]?<>
    <p>Check access without creating a subscription or requesting payment.</p>
    <button type="button" disabled={busy} className="rounded-xl border border-teal-200 p-3" onClick={()=>void run("connect")}>Check {methods[method]} connection</button>
    {connected&&<p role="status" className="text-teal-200">Connected to the {methods[method]} sandbox. Test buyer approval and collection still need checking.</p>}
   </>:<>
    <p>{method==="paypal"?"Add the sandbox app client ID and secret for a PayPal Business test account.":"Add a GoCardless sandbox access token."} Use the protected development branch in Vercel, then redeploy the preview. Keep all keys private.</p>
    <a href={method==="paypal"?"https://developer.paypal.com/dashboard/applications/sandbox":"https://manage-sandbox.gocardless.com/"} target="_blank" rel="noreferrer" className="underline text-teal-200">Open {methods[method]} sandbox setup</a>
   </>}
  </div>
  <label className="block">Monthly test price
   <select disabled={busy} className="mt-2 block max-w-full rounded-xl bg-slate-800 p-3 text-white" value={tier} onChange={e=>{clear();plan(e.target.value as keyof typeof tiers)}}>
    {(Object.keys(tiers) as (keyof typeof tiers)[]).map(k=><option key={k} value={k}>{tiers[k]} · £{(monthlyPence[k]/100).toFixed(2)}</option>)}
   </select></label>
  <p>{method==="paypal"?"Approve a recurring test payment using a PayPal sandbox buyer.":"Approve a Bacs Direct Debit mandate in the sandbox. Checking again after the mandate becomes active creates the monthly test subscription."}</p>
  {ready[method]?<button className="rounded-xl bg-teal-200 p-3 font-bold text-slate-950" disabled={busy} onClick={()=>void run("trial")}>
   {busy?"Checking…":"Start or check "+methods[method]+" test"}</button>:<p role="status">Connect {methods[method]} sandbox credentials in the preview environment to start.</p>}
  {ready[method]&&<button className="block rounded-xl border border-teal-300 p-3" disabled={busy} onClick={()=>void run("collections")}>Check test payments</button>}
  {counts&&<div role="status" className="space-y-3 rounded-xl bg-slate-800 p-4">
   <h3 className="font-bold">{methods[method]} · {tiers[tier]} · {method==="paypal"?"Past 30 days":"Up to 100 bank payments"}</h3>
   <dl className="grid grid-cols-2 gap-3">{[["Collected",counts.collected],["Pending",counts.pending],["Failed or cancelled",counts.failed],["Refunded or reversed",counts.reversed]].map(([label,count])=>
    <div key={label} className="min-w-0"><dt className="text-sm text-slate-300">{label}</dt><dd className="text-xl font-semibold">{count}</dd></div>)}</dl>
   {counts.partial&&<p>Additional records are available. This page shows only part of the history.</p>}
   <p>Partly refunded payments count as reversed. Confirm renewal dates and settlement separately in the provider sandbox.</p>
  </div>}
  {error&&<p role="alert">{error}</p>}
  {result&&<div role="status"><p>{messages[result.stage]}</p>
    {result.stage==="approval"&&result.url&&<a href={result.url} target="_blank" rel="noreferrer" className="text-teal-200 underline">Open {methods[method]} sandbox ↗</a>}</div>}
 </section>
}
