"use client"
import {useEffect,useState} from "react"
import Recording from "../pricing/Recording"
import type {Settings} from "@/app/lib/business-settings"

type State={revision:number,settings:Settings,live:boolean,history:{revision:number,created:string,actor:string,reason:string}[]}
const options:Record<string,string[]>={
 kind:["image","video","voice","text"],period:["month","year"],analytics:["none","basic","advanced"],provider:["disabled","openai"],
 textModel:["gpt-4.1-mini","gpt-4.1-nano","gemini-2.5-flash","disabled"],transcriptionModel:["disabled","whisper-1"],imageModel:["gpt-image-2","gpt-image-2.6-flare","disabled"],
 videoModel:["disabled","veo-3.0-generate-001","gen4_turbo"],voiceModel:["gpt-4o-mini-tts","tts-1","eleven_multilingual_v2","disabled"]
}
const names:Record<string,string>={pence:"Price (pence)",storageGB:"Storage (GB)",days:"Retention (days)",images:"Monthly image credits",text:"Monthly text credits",voice:"Monthly voice credits",advanced:"Advanced driving and ArrivalID",team:"Reporting seats",priority:"Priority support",checkout:"Allow checkout when release gates pass",creativeEnabled:"Allow generation when spending is approved",trialEligible:"Offer a first trial",monthlyCostPence:"Estimated monthly costs (pence, blank if unknown)",storageAlert:"Storage warning (%)"}
const btn="rounded-lg bg-teal-800 px-4 py-2 disabled:opacity-50"
const input="w-full rounded-lg border border-slate-600 bg-slate-950 p-2 text-white"
async function config(body?:object){
 const response=await fetch("/api/v1/configuration",{cache:"no-store",...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})})
 const data=await response.json()
 if(!response.ok)throw Error(data.error||"Settings unavailable")
 return data
}
export default function Configuration(){
 const [state,set]=useState<State>()
 const [form,edit]=useState<Settings>()
 const [reason,explain]=useState("")
 const [note,say]=useState("")
 const [review,stage]=useState<{settings:Settings,token:string,expires:number,restore:number|null,activate:boolean}>()
 const [confirm,type]=useState("")
 const [busy,lock]=useState(false)
 async function refresh(){
  const next=await config()
  set(next);edit(next.settings);stage(undefined);type("");explain("")
 }
 useEffect(()=>{
  let active=true
  config().then(next=>{if(active){set(next);edit(next.settings)}}).catch(()=>{if(active)say("Configuration unavailable.")})
  return ()=>{active=false}
 },[])
 async function submit(restore:number|null=null,activate=false){
  if(!state||!form)return
  lock(true);say("")
  try{
   const body={revision:state.revision,settings:form,reason,restore,activate}
   if(review){
    await config({...body,...review,confirm})
    await refresh();say("New revision saved.")
   }else{
    const next=await config(body)
    stage({...next,restore,activate})
   }
  }catch(e){say((e as Error).message)}finally{lock(false)}
 }
 function fields(obj:object,path:string[]=[]){
  return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Object.entries(obj).filter(([key])=>key!=="mediaRates"&&key!=="approvedRevision"&&key!=="packages"&&key!=="plans"&&key!=="ai").map(([key,value])=>{
   function update(v:string|number|boolean|null){
    const data=structuredClone(form!)
    const section=path.reduce<unknown>((o,k)=>(o as Record<string,unknown>)[k],data) as Record<string,unknown>
    section[key]=v;edit(data)
   }
   return <label key={key} className="text-sm text-slate-200">{names[key]??key.replace(/([A-Z])/g," $1").replace(/^./,s=>s.toUpperCase())}
    {typeof value==="boolean"?<input type="checkbox" className="ml-2" checked={value} onChange={e=>update(e.target.checked)}/>:
     options[key]?<select className={input} value={value} onChange={e=>update(e.target.value)}>{options[key].map(o=><option key={o}>{o}</option>)}</select>:
     <input className={input} type={typeof value==="number"||value===null?"number":"text"} value={value??""} onChange={e=>update(e.target.type==="number"?(e.target.value===""?null:Number(e.target.value)):e.target.value)}/>}
   </label>
  })}</div>
 }
 return <details className="rounded-2xl border border-slate-700 bg-slate-900 p-5">
  <summary className="cursor-pointer text-xl font-bold">Business configuration {state&&" · v"+state.revision}</summary>
  {state&&form&&<>
   <p className="my-3">{state.live?"Production":"Development"} · Prices apply to new subscriptions. Changes create new Stripe prices. Billing credentials and spending approvals stay outside this form.</p>
   <fieldset disabled={busy||!!review} className="space-y-4">
    <details><summary>Billing, access and notifications</summary>{fields(form)}</details>
    {Object.entries(form.plans).map(([k,plan])=><details key={k}><summary>{plan.name} · £{(plan.pence/100).toFixed(2)} / {plan.period}</summary>{fields(plan,["plans",k])}</details>)}
    <details><summary>Recording package costs</summary>
     <p>Enter USD millionths per GB-month for storage and per GB for egress. Use US cents per million requests, pence per dollar and monthly overhead in pence. Include monitoring, processing and payment fees in overhead. Event minutes are planning targets. This calculation never publishes a price.</p>
     {fields(form.mediaRates,["mediaRates"])}
     <Recording plans={Object.values(form.plans)} rates={form.mediaRates} alert={form.storageAlert}/>
    </details>
    <details><summary>AI providers and budget ceilings</summary><p>Amounts in pence. No automatic increases. Video requires separate credits. OpenAI moderates inputs. Each additional provider needs independent approval and a verified rate for its model.</p>{fields(form.ai,["ai"])}</details>
    <details><summary>Credit packages</summary>
     {form.packages.map((p,i)=><div key={i}>{fields(p,["packages",String(i)])}<button onClick={()=>edit({...form,packages:form.packages.filter((_,j)=>i!==j)})}>Remove package</button></div>)}
     <button className={btn} onClick={()=>edit({...form,packages:[...form.packages,{kind:"video",name:"Video credits",credits:1,pence:100}]})}>Add package</button>
    </details>
    <label className="block">Reason for change or rollback<input className={input} value={reason} onChange={e=>explain(e.target.value)} maxLength={200}/></label>
    <button className={btn} disabled={reason.trim().length<5} onClick={()=>submit()}>Review changes</button>
    <p>Live subscriptions require an independent release sign-off, a verified Stripe account with active payouts and separate administrator confirmation. Saving or restoring settings revokes approval. Existing subscriptions are preserved.</p>
    {state.live&&<button className={btn} disabled={busy||reason.trim().length<5} onClick={()=>submit(null,true)}>Review subscription activation</button>}
    <details><summary>Audit history and rollback</summary>
     {state.history.map(h=><div key={h.revision} className="border-b border-slate-700 py-2">v{h.revision} · {new Date(h.created).toLocaleString()} · {h.actor} · {h.reason} {h.revision<state.revision&&<button className={btn} onClick={()=>submit(h.revision)}>Review restore</button>}</div>)}
     {state.revision>0&&<button onClick={()=>submit(0)}>Review original defaults</button>}
    </details>
   </fieldset>
   {review&&<div className="my-4 space-y-3">
    <h3>Confirm revision {state.revision+1}</h3>
    <p>Check billing, access, retention and budget effects. Existing Stripe contracts are preserved. Review expires after two minutes.</p>
    <pre className="max-h-80 overflow-auto bg-slate-950 p-3">{JSON.stringify(review.settings,null,2)}</pre>
    <label>Type {review.activate?"ACTIVATE SUBSCRIPTIONS":"APPLY"} {state.revision+1}<input className={input} autoComplete="off" value={confirm} onChange={e=>type(e.target.value)}/></label>
    <button className={btn} disabled={busy||confirm!==(review.activate?"ACTIVATE SUBSCRIPTIONS ":"APPLY ")+(state.revision+1)} onClick={()=>submit()}>Confirm and apply</button>
    <button className="ml-4" disabled={busy} onClick={()=>{stage(undefined);type("")}}>Cancel</button>
   </div>}
  </>}
  <output aria-live="polite">{note}</output>
 </details>
}
