"use client"
import {useMemo,useState} from "react"
import {calculatePerformance,parsePerformance,breakEven,exportPerformance,currencies,sample,decimal} from "./performance"
const panel="rounded-3xl border border-slate-700 bg-slate-900 p-4 sm:p-6 space-y-4 min-w-0"
const button="rounded-xl bg-teal-200 text-slate-950 font-semibold px-4 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
const pct=(n:number|null)=>n===null?"Not available":n.toFixed(1)+"%"
export default function BusinessPerformance(){
 const [text,setText]=useState(sample),[currency,setCurrency]=useState<string>("GBP")
 const model=useMemo(()=>{try{return {data:calculatePerformance(parsePerformance(text))}}catch(e){return {error:(e as Error).message}}},[text])
 const m=model.data
 const format=(n:number)=>currency+" "+decimal(n)
 const be=m?breakEven(m.latest.revenue,m.latest.direct,m.latest.overhead):null
 function download(){
  if(!m)return
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([exportPerformance(m.periods,currency)],{type:"text/csv;charset=utf-8"}));a.download="business-performance.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 return <section aria-label="Business performance dashboard" className={panel} id="performance">
 <div><span className="text-teal-200 text-sm font-semibold">BUSINESS ANALYSIS · PERFORMANCE</span><h2 className="text-2xl font-bold">Business performance dashboard</h2></div>
 <p>Explore aggregate revenue, costs, profit, budget performance and cash movements in one view. This is a local planning illustration, not financial, tax or accounting advice. Do not enter payment details, names, account information or individual transaction records. Nothing is uploaded or saved.</p>
 <label className="block">Display currency (label only, no conversion)<select className="block bg-slate-950 border border-slate-500 rounded-lg p-3 mt-2 max-w-full" value={currency} onChange={e=>setCurrency(e.target.value)}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label>
 <details open><summary className="cursor-pointer font-semibold py-2">Enter or edit aggregated figures</summary>
 <p className="text-sm my-2">Enter 1–36 consecutive, equally spaced periods, oldest first. All eight amounts are required; use decimal points, no separators or currency symbols. Enter zero only for a known zero amount. Opening cash may be negative. Costs include direct costs and overheads; cash receipts and payments are separate from profit.</p>
 <label className="block">Performance CSV (aggregated periods)<textarea className="block w-full bg-slate-950 border border-slate-500 rounded-xl p-3 mt-2 font-mono text-sm" rows={7} spellCheck={false} autoComplete="off" value={text} onChange={e=>setText(e.target.value)}/></label>
 <div className="flex flex-wrap gap-3 mt-3"><button type="button" className={button} onClick={()=>setText(sample)}>Restore fictional performance sample</button><button type="button" className="underline py-3" onClick={()=>setText("")}>Clear figures</button></div><p className="text-sm mt-2">{text===sample?"Fictional sample; not actual business performance.":"Local figures; not independently verified."}</p>
 </details>
 {model.error&&<p role="alert" className="text-amber-300">{model.error} No results will be calculated until every row is valid.</p>}
 {m&&<>
 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3" aria-label="Performance summary">
 {([["Total revenue",format(m.totals.revenue)],["Gross profit",format(m.totals.gross)],["Gross margin",pct(m.grossMargin)],["Operating profit",format(m.totals.operating)],["Operating margin",pct(m.operatingMargin)],["Total net cash movement",format(m.totals.cashFlow)],["Latest closing cash",format(m.latest.close)],["Revenue vs budget",format(m.totals.revenueVariance)],["Cost vs budget (positive favourable)",format(m.totals.costVariance)]] as const).map(([label,value])=><div key={label} className="bg-slate-950 rounded-xl p-4 min-w-0"><p className="text-sm">{label}</p><strong className="block text-xl text-teal-200 break-words">{value}</strong></div>)}
 </div>
 {m.gaps.length>0&&<p role="status" className="text-amber-300">Cash opening balances do not match the previous closing balance in periods {m.gaps.join(", ")}. Check opening cash or missing transactions. Closing cash is the latest row only, not a chained forecast.</p>}
 <section className="space-y-2"><h3 className="text-lg font-semibold">Revenue and cost trend</h3><p className="text-sm">Bars use a shared scale; teal revenue, gold total costs. Exact figures in the table.</p>
 {m.periods.map(r=>{const high=Math.max(1,...m.periods.flatMap(x=>[x.revenue,x.cost]));return <div key={r.period} className="grid grid-cols-[3rem_1fr] gap-2 items-center"><span>P{r.period}</span><div className="space-y-1"><div className="bg-slate-950 rounded"><div className="bg-teal-300 h-3 rounded" style={{width:100*r.revenue/high+"%"}}/></div><div className="bg-slate-950 rounded"><div className="bg-amber-300 h-3 rounded" style={{width:100*r.cost/high+"%"}}/></div></div></div>})}
 {m.previous&&<p>Latest period revenue change: {format(m.latest.revenue-m.previous.revenue)} · cost change: {format(m.latest.cost-m.previous.cost)}</p>}
 </section>
 <section aria-label="Break-even scenario" className="bg-slate-950 rounded-xl p-4 space-y-2"><h3 className="text-lg font-semibold">Latest-period break-even scenario</h3><p>Assumes overhead is fixed, and direct costs vary in proportion to revenue at the latest observed ratio. Break-even sales = overhead ÷ (1 − direct costs/revenue), rounded up to the next minor currency unit. Excludes tax, finance costs, capacity constraints and changes in cost behaviour.</p>
 <p className="font-bold text-teal-200">{be===null?"Break-even sales not available": "Break-even sales: "+format(be)}</p>
 {be===null&&<p>Requires positive latest revenue and direct costs below revenue; an unrepresentable estimate is also unavailable.</p>}
 {be!==null&&<p>Latest actual minus break-even: {format(m.latest.revenue-be)}.</p>}
 </section>
 <section className="space-y-2"><h3 className="text-lg font-semibold">Period details</h3><p className="text-sm">Gross = revenue − direct costs. Operating = gross − overheads. Cash movement = receipts − payments; closing = opening + movement. Revenue variance = actual − budget; cost variance = budget − actual. Profit and cash are not interchangeable.</p>
 <div tabIndex={0} role="region" aria-label="Scrollable period table" className="overflow-auto rounded-xl border border-slate-600 focus-visible:outline focus-visible:outline-2">
 <table className="w-full text-left text-sm whitespace-nowrap"><caption className="text-left p-3">Exact amounts ({currency}) · horizontal scroll available</caption><thead><tr>{["Period","Revenue","Total cost","Gross profit","Operating profit","Gross margin","Operating margin","Revenue budget variance","Cost budget variance","Opening cash","Net cash flow","Closing cash"].map(h=><th className="p-3" scope="col" key={h}>{h}</th>)}</tr></thead>
 <tbody>{m.periods.map(r=><tr key={r.period} className="border-t border-slate-700"><th scope="row" className="p-3">{r.period}</th>{[r.revenue,r.cost,r.gross,r.operating,pct(r.grossMargin),pct(r.operatingMargin),r.revenueVariance,r.costVariance,r.opening,r.cashFlow,r.close].map((v,i)=><td className="p-3" key={i}>{typeof v==="number"?decimal(v):v}</td>)}</tr>)}</tbody></table></div>
 <button type="button" className={button} onClick={download}>Download performance CSV</button>
 </section></>}
 </section>
}
