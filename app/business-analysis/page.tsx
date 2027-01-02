"use client"
import {useState,useMemo,useRef} from "react"
import {series,forecast} from "./model"
import BusinessPerformance from "./BusinessPerformance"
import {ChartNoAxesCombined} from "lucide-react"
const sample="Week,Orders\n1,32\n2,36\n3,35\n4,42\n5,40\n6,46\n7,49\n8,53"
const panel="bg-slate-900 rounded-3xl border border-slate-700 p-5 space-y-4 min-w-0"
const btn="px-4 py-3 bg-teal-200 text-slate-950 rounded-xl font-semibold"
const fmt=(n:number)=>n.toLocaleString("en-GB",{maximumFractionDigits:2})
function Results({values,metric}:{values:number[],metric:string}){
 const r=forecast(values),[delta,adjust]=useState(0)
 const next=r.next+Math.abs(r.next)*delta/100
 const high=Math.max(...values,r.next),low=Math.min(...values,r.next)
 const x=(i:number)=>20+560*i/values.length
 const y=(n:number)=>high===low?100:180-160*(n-low)/(high-low)
 const last=values.length-1
 const model=r.useTrend?"Linear trend":"Last observed value"
 function download(){
  const text=["Kinseso · Local business analysis",metric,...values.map((v,i)=>"Period "+(i+1)+" = "+v),
   "Latest change = "+fmt(r.change),"Validation periods = "+r.tests,"Trend mean absolute error = "+fmt(r.linear),
   "Last value mean absolute error = "+fmt(r.flat),"Selected method = "+model,"Next estimate = "+fmt(r.next),
   "Scenario adjustment (% of absolute estimate) = "+delta,"Scenario = "+fmt(next),"Estimates depend on the supplied data. Check seasonality and business context."].join("\n")
  const a=document.createElement("a")
  a.href=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}))
  a.download="business-analysis.txt";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 return <div className="space-y-5 min-w-0">
  <section className={panel}>
   <h2 className="text-xl font-bold break-all">{metric} · {values.length} periods</h2>
   <div className="grid sm:grid-cols-3 gap-3">
    {[["Latest actual",r.last],["Change",r.change],["Next estimate",r.next]].map(([label,v])=><div key={label} className="bg-slate-950 p-4 rounded-2xl"><p>{label}</p><strong className="block text-2xl text-teal-200 break-all">{fmt(Number(v))}</strong></div>)}
   </div>
   <svg role="img" aria-label="Observed values followed by a dashed one-period estimate. Exact values appear below." className="w-full bg-slate-950 rounded-xl" viewBox="0 0 600 200">
    {[20,60,100,140,180].map(n=><path key={n} d={"M20 "+n+"h560"} stroke="#26364e"/>)}
    <polyline fill="none" stroke="#5eead4" strokeWidth="3" points={values.map((v,i)=>x(i)+","+y(v)).join(" ")}/>
    <line x1={x(last)} y1={y(r.last)} x2={x(last+1)} y2={y(r.next)} stroke="#fbbf24" strokeDasharray="5 4" strokeWidth="3"/>
    <circle cx="580" cy={y(r.next)} r="6" fill="#fbbf24"/>
   </svg>
   <p className="text-sm">First to latest · solid line. Next estimate · gold dot. Scale {fmt(low)} to {fmt(high)}.</p>
   <details><summary className="cursor-pointer py-2 underline">Observed values by period</summary><ol className="list-decimal pl-8">{values.map((v,i)=><li key={i}>{fmt(v)}</li>)}</ol></details>
  </section>
  <section className={panel}>
   <h2 className="font-bold text-xl">Why this estimate?</h2>
   <p>We predicted each of the last {r.tests} periods using only earlier rows. Average absolute error measures how far predictions missed, in your original units. Lower is better.</p>
   <p>Linear trend · {fmt(r.linear)}<br/>Last observed value · {fmt(r.flat)}</p>
   <p className="text-teal-200">Selected method · {model}</p>
   <p>The trend fits a straight line. The baseline repeats the latest value and wins ties. Selection uses unrounded errors. Small samples, holidays and changing demand can make both unreliable.</p>
   <label className="block">What if the outcome shifts by {delta}% of the estimate’s magnitude?
    <input type="range" min="-50" max="50" value={delta} onChange={e=>adjust(+e.target.value)} className="w-full h-10 accent-teal-300"/>
   </label>
   <output className="block text-xl">Scenario · {fmt(next)}</output>
   <button className={btn} onClick={download}>Download analysis</button>
  </section>
 </div>
}
export default function Analysis(){
 const [text,change]=useState(sample),[error,warn]=useState(""),[busy,wait]=useState(false)
 const version=useRef(0)
 const result=useMemo(()=>{try{return {data:series(text)}}catch(e){return {error:(e as Error).message}}},[text])
 function edit(s:string){version.current++;change(s);warn("");wait(false)}
 return <main className="max-w-6xl mx-auto px-4 py-10 pb-32 space-y-6">
  <header className="rounded-3xl bg-gradient-to-br from-teal-950 to-indigo-950 p-6 space-y-4">
   <ChartNoAxesCombined className="text-teal-200" size={42}/>
   <h1 className="text-4xl font-bold">Business Analysis</h1>
   <p>Explore a sales or operations trend, compare two forecasting methods and test a scenario. All calculations run on this device. Use fictional or aggregated figures without personal details.</p>
   <div className="flex flex-wrap gap-5 text-teal-200 underline"><a href="/analytics">Group a CSV by category</a><a href="/academy">Learn at Kinseso Academy</a></div>
  </header>
  <BusinessPerformance/>
  <div className="grid lg:grid-cols-[20rem_1fr] items-start gap-5">
   <section className={panel}>
    <h2 className="text-xl font-bold">{text===sample?"Sample · weekly orders":"Local data"}</h2>
    <p>Use 6–120 equally spaced periods, oldest first. Include a header, period numbers starting at 1 and one numeric measure. Use consistent units.</p>
    <label className="block">Open UTF-8 CSV · up to 64 KB
     <input type="file" accept=".csv,text/csv" className="block w-full text-sm py-3" onChange={async e=>{
      const file=e.target.files?.[0];e.target.value=""
      if(!file)return
      const id=++version.current
      wait(true);warn("")
      try{
       if(file.size>64000)throw Error()
       const data=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer())
       if(id===version.current)edit(data)
      }catch{if(id===version.current){warn("Unable to read this file. Check size and UTF-8 encoding. Restore the sample or edit the data below.");wait(false)}}
     }}/>
    </label>
    <label className="block">Edit CSV
     <textarea spellCheck={false} autoComplete="off" className="mt-2 p-3 w-full rounded-xl border border-slate-500 font-mono bg-slate-950" rows={10} value={text} onChange={e=>edit(e.target.value)}/>
    </label>
    <button className="underline py-2" onClick={()=>edit(sample)}>Restore sample</button>
    <p role="alert" className="text-amber-200">{busy?"Reading…":error||result.error}</p>
   </section>
   {!busy&&!error&&result.data&&<Results key={version.current} {...result.data}/>}
  </div>
 </main>
}
