"use client"
import {useEffect,useState} from "react"
const money=(n:number)=>"£"+(n/100).toFixed(2)
type Report={sandbox:boolean,mrr:number,arr:number,costs:number|null,margin:number|null,usage:{mb:number},ai:{reserved:number,jobs:number},invoices:{paid:number,collected:number,open:number,trials:number,converted:number},growth:{day:string,joined:number}[],tiers:{plan:string,mrr:number,active:number,trial:number,due:number,canceled:number}[]}
export default function Insights(){
 const [days,period]=useState(30),[report,set]=useState<Report>(),[note,say]=useState(""),[busy,lock]=useState(true)
 async function refresh(sync=false){
  lock(true);say("")
  try{
   let checked=0,skipped=0,offset=0,cursor=""
   const seen=new Set<string>()
   if(sync)for(;;){
    const response=await fetch("/api/v1/insights?offset="+offset,{method:"POST",headers:cursor?{"x-invoice-cursor":cursor}:{}})
    if(!response.ok)throw Error()
    const data=await response.json()
    checked+=data.checked;skipped+=data.skipped
    if(!data.more)break
    if(data.offset<offset||data.offset===offset&&!data.cursor||seen.has(data.cursor))throw Error()
    offset=data.offset;cursor=data.cursor||""
    if(cursor)seen.add(cursor)
    say(checked+" invoices checked so far…")
   }
   const response=await fetch("/api/v1/insights?days="+days,{cache:"no-store"})
   if(!response.ok)throw Error()
   set(await response.json())
   if(sync)say(checked+" invoices checked against Stripe."+(skipped?" "+skipped+" records skipped. Review before relying on totals.":""))
  }catch{set(undefined);say("Report unavailable. Check billing access or refresh later.")}
  finally{lock(false)}
 }
 useEffect(()=>{
  const controller=new AbortController()
  fetch("/api/v1/insights?days="+days,{cache:"no-store",signal:controller.signal})
   .then(r=>{if(!r.ok)throw Error();return r.json()})
   .then(data=>{if(!controller.signal.aborted){set(data);say("")}})
   .catch(()=>{if(!controller.signal.aborted){set(undefined);say("Report unavailable.")}})
   .finally(()=>{if(!controller.signal.aborted)lock(false)})
  return ()=>controller.abort()
 },[days])
 function download(){
  if(!report)return
  const csv=["Tier,Active,Trial,Past due,Canceled,Estimated monthly pence",...report.tiers.map(t=>[t.plan.replace(/[^a-zA-Z]/g,""),t.active,t.trial,t.due,t.canceled,t.mrr].join(",")),"","Days,Paid invoices,Collected pence,AI reserved pence",[days,report.invoices.paid,report.invoices.collected,report.ai.reserved].join(",")].join("\r\n")
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="subscription-report.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 return <details className="bg-slate-900 rounded-2xl p-5 border border-slate-700 mt-4">
  <summary className="font-bold text-xl cursor-pointer">Revenue and service usage</summary>
  <div className="flex flex-wrap gap-4 my-4">
   <select className="bg-slate-800" aria-label="Reporting period" disabled={busy} value={days} onChange={e=>{lock(true);set(undefined);period(Number(e.target.value))}}>{[7,30,90,365].map(n=><option value={n} key={n}>{n} days</option>)}</select>
   <button disabled={busy} onClick={()=>refresh(true)}>Reconcile Stripe invoices</button>
   <button disabled={!report||busy} onClick={download}>Download CSV</button>
  </div>
  <output>{busy?"Updating…":note}</output>
  {report&&<>
   <h3 className="text-teal-200 text-xl">{report.sandbox?"Sandbox · ":""}{money(report.invoices.collected)} paid on {report.invoices.paid} invoices</h3>
   <p>Reconciled GBP invoices since the selected start date, before fees and refunds. Test clock invoices can be future dated. Up to 100 latest invoices per subscription.</p>
   <p className="my-3">Current estimated MRR {money(report.mrr)} · annualised {money(report.arr)} · monthly costs {report.costs===null?"unknown":money(report.costs)} · projected margin {report.margin===null?"unknown":report.margin+"%"}</p>
   <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr>{["Tier","Active","Trial","Past due","Canceled","Est. MRR"].map(s=><th className="pr-4" key={s}>{s}</th>)}</tr></thead><tbody>
   {report.tiers.map(t=><tr key={t.plan}><td>{t.plan}</td><td>{t.active}</td><td>{t.trial}</td><td>{t.due}</td><td>{t.canceled}</td><td>{money(t.mrr)}</td></tr>)}</tbody></table></div>
   <p className="my-2">All trials with a paid invoice · {report.invoices.converted} of {report.invoices.trials} {report.invoices.trials?"("+Math.round(100*report.invoices.converted/report.invoices.trials)+"%)":""}</p>
   <p>{report.usage.mb.toFixed(1)} MB stored clips · {report.ai.jobs} AI jobs · {money(report.ai.reserved)} reserved for AI</p>
   <details><summary>Account growth by day</summary>{report.growth.map(g=><p key={g.day}>{g.day} · {g.joined} joined</p>)}</details>
  </>}
 </details>
}
