"use client"
import {useMemo,useState} from "react"
import {parseCSV,aggregate,exportCSV} from "./csv"

const examples={
 Retail:"Department,Sales,Returns\nHome,105.25,2\nClothing,76.00,1\nHome,24.75,0",
 Fashion:"Collection,Sales,Items\nSummer,420,11\nSpring,210,8\nSummer,90,3",
 Logistics:"Route,Deliveries,Delayed\nNorth,42,3\nSouth,31,2\nNorth,22,0",
 Healthcare:"Service,Appointments,Cancellations\nService A,120,2\nService B,80,6\nService A,60,3",
 Business:"Channel,Revenue,Costs\nDirect,840,410\nReferral,640,300\nDirect,210,140"
}
const field="block bg-slate-950 w-full p-3 rounded-xl border border-slate-600 mt-1"
export default function Analytics(){
 const [sheet,load]=useState(()=>parseCSV(examples.Business)),[title,name]=useState("Business · sample")
 const [group,setGroup]=useState(0),[metric,setMetric]=useState(1),[error,say]=useState("")
 const [currency,money]=useState("Number"),[page,move]=useState(0)
 const result=useMemo(()=>{
  try{return {report:aggregate(sheet.data,group,metric)}}catch{return {error:"Values exceed the safe range."}}
 },[sheet,group,metric])
 const {report}=result
 const fmt=new Intl.NumberFormat("en-GB",currency==="Number"?{maximumFractionDigits:2}:{style:"currency",currency})
 const format=(units:number)=>fmt.format(units/100)
 function read(text:string,label:string){
  try{const next=parseCSV(text);load(next);setGroup(0);setMetric(1);money("Number");move(0);name(label);say("")}
  catch(e){say((e as Error).message+" The previous report is still displayed.")}
 }
 function download(){
  if(!report)return
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([exportCSV(report)],{type:"text/csv"}))
  a.download="grouped-report.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 const max=report?.groups.reduce((n,r)=>Math.max(n,Math.abs(r.value)),1)||1
 return <main className="max-w-5xl mx-auto px-5 py-10 space-y-6">
  <p className="text-teal-200 text-sm font-bold">KINSESO &nbsp; / &nbsp; LOCAL REPORTS</p>
  <h1 className="text-4xl font-bold">Business analytics</h1>
  <a className="block text-teal-200 underline" href="/business-analysis">Forecast a time series in Business Analysis →</a>
  <p>Group a CSV and compare totals on this device. Use fictional or aggregated data only. Keep names, patient details and identifiers out of this tool.</p>
  <div className="flex flex-wrap gap-2">{Object.entries(examples).map(([label,text])=><button className="bg-slate-800 rounded-xl p-3 hover:bg-slate-700" key={label} onClick={()=>read(text,label+" · sample")}>{label} example</button>)}</div>
  <label className="block">Open CSV · comma-separated UTF-8, up to 2 MB and 10,000 rows
   <input className={field} type="file" accept=".csv,text/csv" onChange={async e=>{
    const file=e.target.files?.[0];e.target.value=""
    if(!file)return
    if(file.size>2000000){say("File too large. The previous report is still displayed.");return}
    try{read(new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer()),"Your local file")}catch{say("Unable to read UTF-8. The previous report is still displayed.")}
   }}/></label>
  <p role="alert" className="text-amber-200">{error||result.error}</p>
  <h2 className="text-xl font-semibold">{title}</h2>
  <div className="grid sm:grid-cols-3 gap-3">{["Group by","Sum column"].map((label,k)=><label key={k} className="min-w-0">{label}<select className={field} value={k?metric:group} onChange={e=>{(k?setMetric:setGroup)(+e.target.value);move(0)}}>{sheet.columns.map((col,i)=><option value={i} key={i}>{col}</option>)}</select></label>)}
  <label>Display units<select className={field} value={currency} onChange={e=>money(e.target.value)}>{["Number","GBP","EUR","USD","NGN","INR","CAD"].map(c=><option key={c}>{c}</option>)}</select></label></div>
  <p className="text-slate-300 text-sm">No currency conversion. Use plain numbers with a decimal point and up to two decimal places. Empty or invalid amounts are excluded. Duplicate rows are counted.</p>
  {report&&<><p role="status">{report.n} valid rows · {report.invalid} excluded · {report.groups.length} {report.groups.length===1?"group":"groups"}</p>
   {report.n>0?<><div className="grid sm:grid-cols-2 gap-4">{[["Total",format(report.sum)],["Mean per valid row",format(report.sum/report.n)]].map(([k,v])=><div key={k} className="p-5 rounded-xl bg-slate-900 border border-slate-700"><p>{k}</p><strong className="text-teal-200 text-2xl break-words">{v}</strong></div>)}</div>
    <div className="space-y-4">{report.groups.slice(page*15,page*15+15).map(g=><div key={g.name}>
     <div className="flex justify-between flex-wrap gap-1"><strong className="break-all">{g.name}</strong><span>{g.count} rows · {format(g.value)}</span></div>
     <div aria-hidden className="h-2 rounded-full my-1 bg-slate-800 overflow-hidden"><div className={g.value<0?"bg-amber-300 h-full":"bg-teal-300 h-full"} style={{width:100*Math.abs(g.value)/max+"%"}}/></div>
    </div>)}</div>
    <p className="text-sm">Bars compare absolute totals. Negative totals have a minus sign.</p>
    <div className="flex flex-wrap gap-3 items-center">{report.groups.length>15&&<><button disabled={!page} className="p-3 disabled:opacity-50" onClick={()=>move(page-1)}>Previous</button><span>Page {page+1}</span><button className="p-3 disabled:opacity-50" disabled={(page+1)*15>=report.groups.length} onClick={()=>move(page+1)}>Next</button></>}
    <button className="rounded-lg bg-teal-200 text-slate-950 p-3 font-bold" onClick={download}>Download grouped CSV</button></div></>:<p>Choose a column containing numbers.</p>}</>}
  <button className="underline" onClick={()=>read(examples.Business,"Business · sample")}>Clear file and restore sample</button>
 </main>
}
