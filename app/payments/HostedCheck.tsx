"use client"

import {useState} from "react"
import {ArrowUpRight,CheckCircle2,Clock3,TriangleAlert} from "lucide-react"
import type {HostedReport} from "../lib/bacs-monitor"

const endpoint="https://kinseso-gocardless-sandbox.vercel.app/api/billing/webhook"
const merchant={successful:"Sandbox verified",in_review:"Under review",action_required:"Action needed",unknown:"Unverified"}
const stages={scheduled:"Scheduled",pending:"Pending",confirmed:"Confirmed, awaiting payout",paid_out:"Test payout verified",
 failed:"Failed",cancelled:"Cancelled",reversed:"Refunded or reversed",review:"Check required"}
const dates=new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeZone:"UTC"})

function Setup(){
 const [status,setStatus]=useState("")
 async function copy(){
  try{await navigator.clipboard.writeText(endpoint);setStatus("Address copied.")}
  catch{setStatus("Select and copy the address above.")}
 }
 return <details className="mt-3 text-sm">
  <summary className="cursor-pointer font-semibold text-teal-200">Connect the sandbox webhook</summary>
  <ol className="list-decimal pl-5 mt-3 space-y-3">
   <li>Open <a href="https://manage-sandbox.gocardless.com/developers/webhook-endpoints" target="_blank" rel="noreferrer" className="underline">GoCardless sandbox endpoints</a>. Add this address once.
    <code className="block my-2 break-all rounded-lg bg-slate-900 p-3 text-sm">{endpoint}</code>
    <button type="button" onClick={copy} className="border border-slate-500 p-2 rounded-lg">Copy address</button>
    <span className="ml-2" role="status">{status}</span>
   </li>
   <li>Save the endpoint secret as <code className="break-all">GOCARDLESS_SANDBOX_WEBHOOK_SECRET</code> in the <a className="underline" href="https://vercel.com/kingsley-iziegbe-agbeso-s-projects/kinseso-gocardless-sandbox/settings/environment-variables" target="_blank" rel="noreferrer">separate sandbox receiver</a>. Select Sensitive and Production for that project only. Keep the secret private.</li>
   <li>Once the receiver has redeployed, send a test payment webhook with a payment ID from GoCardless, then refresh these checks.</li>
  </ol>
 </details>
}

export default function HostedCheck({result}:{result:HostedReport}){
 if(result.status!=="checked")return <p role="status" className="rounded-lg p-3 bg-slate-800 text-sm">
  {result.status==="missing"?"Connect GoCardless to review the hosted test.":result.status==="review"?
   "The hosted Direct Debit records need review. Check the original test in GoCardless before starting another.":
   "The hosted Direct Debit check is unavailable. Refresh later."}
 </p>
 const {delivery,first,renewal}=result
 return <section className="space-y-4" aria-label="Hosted Direct Debit test">
  <div>
   <div className="flex flex-wrap items-center justify-between gap-1">
    <h4 className="font-bold">GoCardless · Direct Debit</h4>
    <span className="text-sm text-teal-100">Professional · £{(result.pence/100).toFixed(2)} monthly</span>
   </div>
   <p className="mt-1 text-sm text-slate-300">Shared test with two payments. No real funds move.</p>
  </div>
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
   {[first,renewal].map((cycle,i)=>{
    const paid=cycle.stage==="paid_out"
    const waiting=["pending","confirmed","scheduled"].includes(cycle.stage)
    const Icon=paid?CheckCircle2:waiting?Clock3:TriangleAlert
    return <div key={cycle.date} className="rounded-xl bg-slate-900 p-3">
     <p className="text-sm text-slate-300">{i===0?"First debit":"Renewal"}</p>
     <time className="font-bold text-lg" dateTime={cycle.date}>{dates.format(new Date(cycle.date))}</time>
     <p className={"mt-1 flex gap-2 items-center text-sm "+(paid?"text-teal-200":waiting?"text-sky-200":"text-amber-200")}>
      <Icon size={16} aria-hidden className="shrink-0"/>{stages[cycle.stage]}
     </p>
    </div>
   })}
  </div>
  <dl className="text-sm divide-y divide-slate-800">{[
   ["Merchant",merchant[result.merchant]],["Hosted checkout","Mandate approved"],["Mandate now",result.mandate],
   ["Monthly plan",result.plan],["Direct webhooks",delivery?String(delivery.direct)+" matched":"Unavailable"],
   ["Replayed events",delivery?String(delivery.replay)+" matched":"Unavailable"]
  ].map(([key,value])=><div key={key} className="flex justify-between gap-x-3 gap-y-1 flex-wrap py-2">
   <dt className="text-slate-300">{key}</dt><dd className="font-semibold first-letter:uppercase">{value}</dd>
  </div>)}</dl>
  <div className="text-sm border-t border-slate-700 pt-3">
   <p>{!delivery?"Webhook history is unavailable.":delivery.direct>0?"GoCardless sent signed events for this test.":
    delivery.receiverSeen?"The receiver has a signed sandbox delivery. None matches these debits yet.":
    "Waiting for a signed delivery from GoCardless. Replays are counted separately."}</p>
   {delivery&&!delivery.receiverSeen&&<Setup/>}
   <p className="mt-3 text-slate-300">Live merchant approval is unverified. <a className="text-teal-200 underline" target="_blank" rel="noreferrer" href="https://manage.gocardless.com/">Check live account <ArrowUpRight className="inline" size={15} aria-hidden/></a></p>
  </div>
 </section>
}
