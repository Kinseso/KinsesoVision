"use client"
import {useCallback,useEffect,useRef,useState} from "react"
import type {Check} from "../lib/gateway-review"

const labels={essential:"Personal",professional:"Professional",premium:"Business"}
const hints={
 missing:"Add sandbox keys",
 unavailable:"Verify sandbox access",
 new:"Connected · no test started",
 incomplete:"Continue the existing approval",
 review:"Check the provider’s records",
 checked:"History checked"
}
type Review={checked:string;checks:Check[]}
function action(row:Check){
 const c=row.counts
 if(!c)return hints[row.stage]
 if(c.partial)return "Check full history in the provider dashboard"
 if(c.failed||c.reversed)return "Review failed or reversed payments"
 if(c.pending)return "Wait for collection"
 if(!c.collected)return "No collected payment in this period"
 if(c.collected===1)return "One collection found. Check the next renewal."
 return "Confirm the renewal dates with the provider"
}
function save(result:Review){
 const a=document.createElement("a")
 a.href=URL.createObjectURL(new Blob([JSON.stringify({scope:"Sandbox only. No live funds or membership changes.",...result},null,2)],{type:"application/json"}))
 a.download="kinseso-sandbox-"+result.checked.slice(0,10)+".json";a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export default function Review({configured}:{configured:boolean}){
 const [data,report]=useState<Review>(),[error,warn]=useState(""),[busy,wait]=useState(false)
 const active=useRef(false)
 const refresh=useCallback(async()=>{
  if(active.current)return
  active.current=true;wait(true);warn("");report(undefined)
  try{
   const r=await fetch("/api/v1/gateway-sandbox/review",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}",cache:"no-store"})
   const result=await r.json()
   if(!r.ok||result.checks?.length!==6)throw Error()
   report(result)
  }catch{warn("History unavailable. Wait a few minutes and refresh the checks.")}
  finally{active.current=false;wait(false)}
 },[])
 useEffect(()=>{if(configured)void refresh()},[refresh,configured])
 if(!configured)return <p className="text-sm text-slate-300">Once credentials are configured, this page checks sandbox access and existing test payments automatically.</p>
 return <section aria-label="Sandbox overview" className="space-y-3 rounded-xl bg-slate-950 p-4">
  <h3 className="font-semibold text-teal-200">Test payment overview</h3>
  <p className="text-sm">Checks your existing sandbox tests when you open this page. PayPal covers the past 30 days. GoCardless shows up to 100 payments. Verify renewal dates and settlement in each dashboard.</p>
  <p role="status">{busy?"Checking both providers…":error|| (data?"Checked "+new Date(data.checked).toLocaleString("en-GB"):"")}</p>
  {data&&["paypal","gocardless"].map(method=><div key={method}>
   <h4 className="font-bold">{method==="paypal"?"PayPal":"GoCardless"}</h4>
   <ul className="divide-y divide-slate-700">{data.checks.filter(x=>x.method===method).map(row=><li className="py-3 text-sm" key={row.tier}>
    <strong>{labels[row.tier]} · £{(row.pence/100).toFixed(2)}</strong>
    <p className="text-teal-100">{action(row)}</p>
    {row.counts&&<p>Collected {row.counts.collected} · Pending {row.counts.pending} · Failed {row.counts.failed} · Reversed {row.counts.reversed}</p>}
   </li>)}</ul></div>)}
  <div className="flex flex-wrap gap-3">
   <button className="rounded-lg border p-3" type="button" disabled={busy} onClick={()=>void refresh()}>Refresh checks</button>
   {data&&<button className="rounded-lg border p-3" type="button" onClick={()=>save(data)}>Save test report</button>}
  </div>
 </section>
}
