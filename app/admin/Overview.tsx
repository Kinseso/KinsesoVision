"use client"
import type {subscriptionSummary} from "@/app/lib/subscription-summary"
import {useEffect,useState} from "react"
type Account={ref:string,email:string,joined:string,mode:string,revision:number}
type Snapshot={chief:boolean,bootstrap?:string,subscriptions:ReturnType<typeof subscriptionSummary>|null,sandbox:boolean,users:{total:number,recent:number},roles:{suspended:number,invitations:number},staff:number,support:{waiting:number,total:number,closed:number},alerts:number,history:{actor:string,subject:string,action:string,created:string}[],receipts:{total:number,currency:string,units:string}[],checkout:boolean,portal:boolean}
function amount(currency:string,units:string){
 if(!Number.isSafeInteger(Number(units)))return units+" minor units "+currency
 const f=new Intl.NumberFormat("en-GB",{style:"currency",currency})
 return f.format(Number(units)/10**(f.resolvedOptions().maximumFractionDigits??2))
}
const box="bg-slate-900 rounded-2xl p-5 border border-slate-700 min-w-0"
const btn="px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-sm"
const labels:Record<string,string>={admin:"Approve administrator",chief:"Approve chief administrator",support:"Limit to support",invite:"Invite to support",revoke:"Remove staff access",suspend:"Suspend account",restore:"Restore as member"}
async function control(input?:object){
 const r=await fetch("/api/v1/control",{cache:"no-store",signal:AbortSignal.timeout(15000),...(input?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input)}:{})})
 const data=await r.json()
 if(!r.ok)throw Error(data.error||"Dashboard unavailable.")
 return data
}
export default function Overview(){
 const [summary,set]=useState<Snapshot>(),[email,edit]=useState(""),[user,show]=useState<Account>(),[note,say]=useState(""),[busy,lock]=useState(false)
 async function refresh(){
  try{set(await control())}catch{set(undefined);say("Summary unavailable. Refresh or sign in again.")}
 }
 useEffect(()=>{
  const initial=setTimeout(()=>void refresh(),0)
  const timer=setInterval(()=>{if(!document.hidden)void refresh()},60000)
  return ()=>{clearTimeout(initial);clearInterval(timer)}
 },[])
 async function change(action:string){
  lock(true);say("")
  try{
   const input={action,email:email.trim(),ref:user?.ref,revision:user?.revision}
   const review=await control(input)
   let next=review
   if(action!=="lookup"){
    const confirm=prompt(labels[action]+" for "+user?.email+"? This ends their current sessions. Type "+action.toUpperCase()+" to confirm.")
    if(confirm===null)return
    next=await control({...input,token:review.token,expires:review.expires,confirm})
   }
   show(next)
   if(action!=="lookup"){say("Account updated.");await refresh()}
  }catch(e){show(undefined);say(e instanceof Error?e.message:"Please retry.")}
  finally{lock(false)}
 }
 return <section className="mt-3 space-y-4">
 <div className="flex items-center justify-between gap-2"><h1 className="text-3xl font-bold">Operations overview</h1><button className={btn} onClick={()=>{say("");void refresh()}}>Refresh summary</button></div>
 <nav className="flex flex-wrap gap-4 text-teal-200 underline"><a href="#inbox">Support inbox</a><a href="#members">Accounts</a><a href="#cloud">Storage and couriers</a><a href="/payments">Payments</a></nav>
 {summary&&<>
 <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[
 ["Accounts",summary.users.total,summary.users.recent+" joined in 7 days"],
 ["Waiting for staff",summary.support.waiting,summary.support.closed+" resolved of "+summary.support.total],
 ["Staff enrolled",summary.staff,summary.roles.invitations+" support grants"],
 ["Suspended",summary.roles.suspended,summary.alerts+" busy access counters"]
 ].map(([label,n,detail])=><div key={label} className={box}><p className="text-sm">{label}</p><strong className="block my-2 text-3xl text-teal-200">{n}</strong><small className="text-slate-300">{detail}</small></div>)}</div>
 <section className={box}>
 <h2 className="text-xl font-bold">{summary.sandbox?"Sandbox subscriptions":"Subscriptions"}</h2>
 {summary.subscriptions?<>
 <p>{summary.subscriptions.active} active · {summary.subscriptions.trialing} on trial · {summary.subscriptions.pastDue} past due · {summary.subscriptions.canceled} canceled</p>
 <small>See Revenue and service usage for recurring estimates and reconciled invoices.</small></>:<p>Subscription data unavailable.</p>}
 </section>
 <div className="grid md:grid-cols-2 gap-3">
 <section className={box}><h2 className="text-xl font-bold mb-3">Payments</h2>
 <p>Stripe checkout · {summary.checkout?"Enabled":"Unavailable"}</p>
 <p>Billing portal · {summary.portal?"Enabled":"Unavailable"}</p>
 {!summary.checkout&&<p className="my-2 text-amber-200">Verify Stripe and configure a live payment link, receipt webhook and production switch before collecting payments.</p>}
 <p className="text-sm mt-3">Confirmed checkout totals before fees and refunds</p>
 {summary.receipts.length?summary.receipts.map(r=><p key={r.currency}>{r.total} payments · {amount(r.currency,r.units)}</p>):<p>No confirmed receipts recorded.</p>}</section>
 <section className={box}><h2 className="text-xl font-bold mb-3">Security and access history</h2>
 <p className="text-sm mb-2">Active 15-minute counters with 10 or more account requests · {summary.alerts}. Counters can include successful requests.</p>
 {!summary.history.length&&<p>No account changes recorded yet.</p>}
 <div className="max-h-40 overflow-auto">{summary.history.map((h,i)=><p className="border-t py-2 border-slate-700 text-sm" key={i}>{new Date(h.created).toLocaleString("en-GB")} · {h.actor} · {h.action} · {h.subject}</p>)}</div></section>
 </div></>}
 <section id="members" className={box+" scroll-mt-40"}><h2 className="text-xl font-bold">Member and staff access</h2>
 {!summary?.chief?<div>
  <p>Only chief administrators can assign access.</p>
  {summary?.bootstrap&&<details className="mt-2"><summary>Set up the first chief administrator</summary>
   <p>Ask the deployment owner to verify your identity and set KINSESO_CHIEF_REF to your account reference in this environment only. Redeploy and sign in again.</p>
   <code className="break-all">{summary.bootstrap}</code>
  </details>}
 </div>:<>
 <p className="mt-3 font-bold text-teal-200">Chief administrator · role approvals</p>
 <p>Support handles tickets. Administrator adds operational controls and reporting. Chief administrator can also appoint or remove other chiefs. Grant only the access required for the job.</p>
 <p className="text-sm my-2">Look up a registered email. Support staff can read all customer conversations. Verify identity before granting access.</p>
 <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void change("lookup")}}>
 <input className="rounded-lg border border-slate-500 p-2 flex-1 min-w-0" type="email" required placeholder="Registered email" aria-label="Registered email" value={email} disabled={busy} onChange={e=>{edit(e.target.value);show(undefined);say("")}}/>
 <button disabled={busy} className={btn}>Find account</button></form>
 <p role="status" className="text-teal-200">{busy?"Checking…":note}</p>
 {user&&<div className="mt-3 space-y-2 break-words"><p>{user.email} · {user.mode} · joined {new Date(user.joined).toLocaleDateString("en-GB")} · ref ending {user.ref.slice(-8)}</p>
 {user.mode==="invited"&&<p>First confirm staff identity. Before approving higher access, have the member sign in and visit <a href="/staff-setup" className="underline">/staff-setup</a> to enrol. No email is sent.</p>}
 <div className="flex flex-wrap gap-3">{(user.mode==="member"?["invite","suspend"]:["invited","admin","chief"].includes(user.mode)?["support","admin","chief","revoke","suspend"].filter(k=>k!==(user.mode==="invited"?"support":user.mode)):user.mode==="suspended"?["restore"]:[]).map(k=><button key={k} className={btn} disabled={busy} onClick={()=>change(k)}>{labels[k]}</button>)}</div></div>}
 </>}
 </section></section>
}
