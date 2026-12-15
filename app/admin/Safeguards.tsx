"use client"
import {useState} from "react"

type Metrics={marks:number;pairs:number;mutual:number;clustered:number;asOf:number}
type Billing={mode:string;charges:boolean;payouts:boolean;due:number;overdue:number;pending:number;checkedAt:string}
function Review({billing}:{billing:boolean}){
 const [result,set]=useState<Metrics|Billing>()
 const [busy,lock]=useState(false)
 const [error,say]=useState("")
 async function check(){
  lock(true);say("");set(undefined)
  try{
   const r=await fetch(billing?"/api/v1/stripe-readiness":"/api/v1/admin/recognition",{
    method:billing?"POST":"GET",cache:"no-store",signal:AbortSignal.timeout(15000)})
   if(!r.ok)throw Error()
   const body=await r.json()
   const summary=billing?body:body.data
   if(!summary)throw Error()
   set(summary)
  }catch{say(billing?"Status unavailable. Check Stripe directly.":"Review unavailable. Refresh and retry.")}
  finally{lock(false)}
 }
 return <section className="min-w-0 space-y-3 rounded-xl bg-slate-950 p-4">
  <h3 className="font-bold">{billing?"Stripe account status":"Creator recognition · last 30 days"}</h3>
  <p>{billing?"A status check cannot activate checkout or change payouts.":"Each author counts once per recipient. Mutual recognition and repeated marks are review signals only. No account is penalised or paid."}</p>
  <button type="button" className="rounded-lg bg-teal-800 px-3 py-2" onClick={check} disabled={busy}>{billing?"Check Stripe status":"Review recognition"}</button>
  <div role="status">{busy?"Checking…":error}
   {result&&("mode" in result?<><p>{result.mode} · Charges {result.charges?"enabled":"disabled"} · Payouts {result.payouts?"enabled":"disabled"}</p>
    <p>Pending {result.pending} · Due {result.due} · Overdue {result.overdue}</p>
    <small>{new Date(result.checkedAt).toLocaleString()}</small></>:<>
    <p>Helpful marks {result.marks} · Distinct author-to-recipient pairs {result.pairs}</p>
    <p>Repeat marks excluded {result.marks-result.pairs} · Mutual pairs {result.mutual}</p>
    <p>Pairs with at least five marks in one direction {result.clustered}</p>
    <small>{new Date(result.asOf).toLocaleString()}</small></>)}
  </div>
 </section>
}
export default function Safeguards(){
 return <details className="mx-auto my-4 max-w-6xl rounded-2xl bg-slate-900 p-5 text-slate-100">
  <summary className="cursor-pointer text-xl font-bold">Rewards and payment checks</summary>
  <div className="mt-4 grid gap-4 md:grid-cols-2"><Review billing={false}/><Review billing/></div>
 </details>
}
