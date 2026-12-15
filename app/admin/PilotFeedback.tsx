"use client"
import {useState} from "react"
import {reportCSV,type Summary} from "../lib/pilot-feedback"
export default function PilotFeedback(){
 const [report,show]=useState<Summary>(),[busy,set]=useState(false),[error,warn]=useState("")
 async function read(days:number){
  set(true);show(undefined);warn("")
  try{
   const res=await fetch("/api/v1/pilot-feedback?days="+days,{cache:"no-store",signal:AbortSignal.timeout(12000)})
   const data=await res.json()
   if(!res.ok){warn(data.error||"Report unavailable.");return}
   show(data)
  }catch{warn("Could not load feedback. Check your connection and retry.")}
  finally{set(false)}
 }
 return <details className="mx-auto my-4 max-w-6xl rounded-2xl bg-slate-900 p-5 text-slate-100">
  <summary className="cursor-pointer text-xl font-bold">TrustCloud pilot feedback</summary>
  <div className="space-y-4 mt-4">
   <p>Each support conversation contributes its latest complete response in the selected period. People can use multiple browsers or share one. Results are self-reported and trial interest does not establish sales.</p>
   <div className="flex flex-wrap gap-3">{[7,30].map(days=><button key={days} className="rounded-lg bg-teal-800 px-4 py-3 aria-pressed:ring-2" aria-pressed={report?.days===days} disabled={busy} onClick={()=>read(days)}>Last {days} days</button>)}</div>
   <p role="status">{busy?"Loading review counts…":error|| (report&&("Conversations "+report.conversations+" · Complete responses "+report.valid)+" · "+report.repeats+" earlier responses excluded · "+report.invalid+" invalid entries excluded")}</p>
   {report&&<>
    <div className="rounded-xl bg-slate-950 p-4"><h3 className="font-bold text-teal-200">Recommended checks</h3><ol className="list-decimal pl-5">{report.actions.map(a=><li key={a}>{a}</li>)}</ol></div>
    <div className="grid gap-4 md:grid-cols-2">{report.counts.map(q=><section key={q.label} className="rounded-xl border border-slate-600 p-4">
     <h3 className="font-bold mb-2">{q.label}</h3>
     <dl>{q.options.map(o=><div key={o.answer} className="flex justify-between gap-3 py-1"><dt>{o.answer}</dt><dd className="font-bold text-teal-200">{o.count}</dd></div>)}</dl>
    </section>)}</div>
    <p>Checked {new Date(report.asOf).toLocaleString()}. Includes retained messages only. The support inbox keeps up to 100 messages per conversation.</p>
    <a className="underline text-teal-200" download={"pilot-"+report.days+"days.csv"} href={"data:text/csv;charset=utf-8,"+encodeURIComponent(reportCSV(report))}>Download aggregate CSV</a>
   </>}
  </div>
 </details>
}
