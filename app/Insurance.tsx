"use client"
import {useState} from "react"
import {reference} from "../trust/lib/references"
import InternationalComparison from "./InsuranceInternational"
import {emptyQuote,type InternationalQuote} from "./lib/international-cover"
const covers={
 Car:["Annual mileage and use","Named drivers","Courtesy car and windscreen limits"],
 Van:["Business use and deliveries","Tools left overnight","Replacement van"],
 Home:["Buildings and contents limits","Single item limits","Accidental damage"],
 Landlord:["Tenant types","Unoccupied periods","Loss of rent"],
 Business:["Public liability limit","Employers’ liability terms","Tools and stock"],
 Travel:["Destination and trip length","Cancellation and baggage limits","Medical exclusions"],
 Fleet:["Vehicles and drivers","Overnight locations","Replacement vehicles"]
}
type Cover=keyof typeof covers
const money=(p:number)=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(p/100)
const amount=(n:string)=>/^\d{1,8}(\.\d{1,2})?$/.test(n)?Math.round(Number(n)*100):null
export function annualCost(val:(n:string)=>string){
 const split=val("mode")==="monthly",fees=amount(val("Other fees (£)")||"0"),first=amount(val("Initial payment (£)")),n=/^[0-9]{1,2}$/.test(val("Payments left"))?Number(val("Payments left")):0,each=amount(val("Each payment (£)"))
 const base=split?first!==null&&each!==null&&Number.isInteger(n)&&n>0&&n<=12?first+n*each:null:amount(val("Annual premium (£)"))
 return {split,total:base===null||fees===null?null:base+fees}
}
function Summary({info,kind}:{info:Record<string,string>,kind:Cover}){
 const quotes=["A","B","C"].flatMap(letter=>{
  const val=(field:string)=>info[kind+letter+field]||""
  const {total}=annualCost(val)
  return total===null?[]:[{letter,total,ref:val("ref"),provider:val("Provider"),excess:val("Total excess per claim"),limits:val("Limits and exclusions"),extras:val("Optional extras")}]
 })
 if(quotes.length<2)return <p>Complete two prices to see the difference in yearly cost.</p>
 const low=Math.min(...quotes.map(x=>x.total))
 return <article><h2>Yearly cost comparison</h2>
 <p>Includes entered fees. The lowest cost may have different exclusions, cover limits or excess. Compare the policy documents before deciding.</p>
 <div className="cards">{quotes.map(x=><div key={x.letter} style={{overflowWrap:"anywhere"}}>
 <strong>Quote {x.letter} · {x.provider||"Unnamed"}</strong>
 <small className="kv-reference">{x.ref}</small>
 <p>{money(x.total)} · {x.total===low?"Lowest entered cost":money(x.total-low)+" above lowest"}</p>
 <p>Excess per claim · {x.excess||"Check policy"}</p>
 </div>)}</div>
 <p>Download the entered comparison for discussion with an authorised broker. The file is unencrypted and does not provide cover.</p>
 <button type="button" onClick={async()=>{
  const {downloadCSV}=await import("./lib/planning")
  downloadCSV("kinseso-cover-comparison",[
   ["Planning only","Quote","Provider","Annual total with fees (GBP)","Difference from lowest (GBP)","Excess","Limits and exclusions","Optional extras","Quote reference"],
   ...quotes.map(x=>[kind,x.letter,x.provider,(x.total/100).toFixed(2),((x.total-low)/100).toFixed(2),x.excess,x.limits,x.extras,x.ref])
  ])
 }}>Download comparison CSV</button></article>
}
export function renewalReminder(date:string,today:string,stamp:Date){
 const asDay=(input:string)=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(input))return NaN
  const n=Date.parse(input+"T00:00:00Z")
  return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===input?n:NaN
 }
 const renew=asDay(date),start=asDay(today),day=86400000
 if(!Number.isFinite(renew)||!Number.isFinite(start)||renew<start||date>"9999-12-30")return
 const check=Math.max(start,renew-21*day)
 const compact=(time:number)=>new Date(time).toISOString().slice(0,10).replaceAll("-","")
 const body=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Kinseso//Renewal planner//EN","BEGIN:VEVENT",
  "UID:cover-"+compact(renew)+"@kinsesogroups.co.uk","DTSTAMP:"+stamp.toISOString().replace(/[-:]/g,"").slice(0,15)+"Z",
  "DTSTART;VALUE=DATE:"+compact(check),"DTEND;VALUE=DATE:"+compact(check+day),"SUMMARY:Review insurance renewal",
  "DESCRIPTION:Check renewal on "+date+" with your insurer.","CLASS:PRIVATE","TRANSP:TRANSPARENT",
  "BEGIN:VALARM","TRIGGER:PT9H","ACTION:DISPLAY","DESCRIPTION:Review renewal","END:VALARM","END:VEVENT","END:VCALENDAR",""].join("\r\n")
 return {body,day:new Date(check).toISOString().slice(0,10)}
}
function Reminder({date}:{date:string}){
 if(!date)return null
 const now=new Date(),today=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
 const reminder=renewalReminder(date,today,now)
 if(!reminder)return <p role="status">Choose a current or future renewal date.</p>
 return <><p>Review on {reminder.day}, up to 21 days before renewal. The calendar file contains the dates and a private reminder. Import it in your calendar and confirm alerts are enabled.</p>
  <button type="button" onClick={()=>{
   const a=document.createElement("a")
   a.href=URL.createObjectURL(new Blob([reminder.body],{type:"text/calendar;charset=utf-8"}))
   a.download="kinseso-renewal-"+date+".ics";a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }}>Save calendar reminder</button></>
}
export default function Insurance(){
 const [kind,pick]=useState<Cover>("Car"),[info,set]=useState<Record<string,string>>({}),[step,go]=useState("Compare")
 const [international,setInternational]=useState<Record<string,InternationalQuote[]>>({})
 return <main className="suite">
 <small>{step==="International comparison"?"INTERNATIONAL INSURANCE / PLANNING TOOL":"UK INSURANCE　/　PLANNING TOOL"}</small><h1>Compare your cover</h1>
 <p>Use figures from quotes you already have. Kinseso does not recommend, arrange or sell policies here. Entries are temporary. Leave out personal, medical and payment details.</p>
 {step==="International comparison"?<p>International entries use temporary labels A, B and C, not insurer or policy references. Print or download your figures before leaving.</p>:<p>Each completed quote gets a Kinseso planning reference. Editing the price creates a new reference. Print or download your figures before leaving. Your insurer may use a different reference.</p>}
 <div className="bar">{["Compare","International comparison","Renewal","Claim preparation",...(["Car","Van","Fleet"].includes(kind)?["Change vehicle"]:[])].map(x=><button key={x} aria-pressed={step===x} onClick={()=>go(x)}>{x}</button>)}</div>
 <p className="print-cover">{kind} · {step}</p><label>Cover type<select value={kind} onChange={e=>{pick(e.target.value as Cover);if(step!=="International comparison")go("Compare")}}>{Object.keys(covers).map(x=><option key={x}>{x}</option>)}</select></label>
 <article><h2>{kind} cover questions</h2>{covers[kind].map(x=><p key={x}>{x} — what does the policy include or exclude?</p>)}</article>
 {step==="International comparison"?<InternationalComparison kind={kind} quotes={international[kind]||[emptyQuote(),emptyQuote(),emptyQuote()]} update={quotes=>setInternational({...international,[kind]:quotes})}/>:step==="Change vehicle"?<Vehicle kind={kind} info={info} set={set}/>:step==="Compare"?<><p>Enter either the full annual price or the initial payment, number of remaining instalments and amount of each. Include any extra fees once. Excess is shown separately.</p>
 <div className="cards">{["A","B","C"].map(letter=>{
 const key=kind+letter
 const val=(n:string)=>info[key+n]||""
 function edit(name:string,value:string){
  const next={...info,[key+name]:value}
  const updated=annualCost(n=>next[key+n]||"")
  next[key+"ref"]=updated.total===null?"":updated.total===total&&updated.split===split&&val("ref")?val("ref"):reference("INS")
  set(next)
 }
 const field=(n:string,numeric=false)=><label key={n}>{n}<input inputMode={numeric?"decimal":"text"} maxLength={numeric?11:120} value={val(n)} onChange={e=>edit(n,e.target.value)}/></label>
 const {split,total}=annualCost(val)
 return <article key={letter}><h2>Quote {letter}</h2>
 {total!==null&&<small className="kv-reference">Quote reference <b>{val("ref")}</b></small>}
 {field("Provider")}
 <label>Payment schedule<select value={val("mode")||"annual"} onChange={e=>edit("mode",e.target.value)}><option value="annual">Annual</option><option value="monthly">Instalments</option></select></label>
 {(split?["Initial payment (£)","Payments left","Each payment (£)"]:["Annual premium (£)"]).map(x=>field(x,true))}
 {field("Other fees (£)",true)}<output>{total===null?"Enter valid prices to see the total":"Total for the year · "+money(total)}</output>
 {field("Total excess per claim")}{field("Limits and exclusions")}{field("Optional extras")}
 {total!==null&&<button type="button" onClick={async()=>{
  const {downloadCSV}=await import("./lib/planning")
  downloadCSV("kinseso-"+val("ref"),[
    ["Planning only","No cover issued"],["Quote reference",val("ref")],["Cover type",kind],
    ["Provider",val("Provider")],["Payment schedule",split?"Instalments":"Annual"],
    ...(split?["Initial payment (£)","Payments left","Each payment (£)"]:["Annual premium (£)"]).map(key=>[key,val(key)]),
    ["Other fees (£)",val("Other fees (£)")||"0"],["Total for the year (GBP)",(total/100).toFixed(2)],
    ...["Total excess per claim","Limits and exclusions","Optional extras"].map(key=>[key,val(key)])
  ])
 }}>Download quote {letter} CSV</button>}
 </article>
 })}</div><Summary info={info} kind={kind}/></>:step==="Renewal"?<article><h2>Before renewal</h2><p>Check the renewal date, automatic renewal setting and cancellation charges in your documents. Compare equivalent cover, excesses and the total payable. Confirm the replacement start date before ending existing cover.</p><label>Renewal date<input type="date" value={info[kind+"date"]||""} onChange={e=>set({...info,[kind+"date"]:e.target.value})}/></label><Reminder date={info[kind+"date"]||""}/></article>:
 <article><h2>Prepare for a claim</h2><div className="bar"><a href="/report" target="_blank" rel="noopener">Review incident reports ↗</a><a href="/trust/app/evidence" target="_blank" rel="noopener">Find a saved clip ↗</a></div><p>Use the claims contact in your policy documents. Check the reporting deadline and ask which evidence to provide. Keep the original files and a record of conversations. This page cannot submit a claim.</p><a href="/trust/app/incidents">Review test incidents</a> · <a href="/trust/app/evidence">Open test evidence vault</a></article>}
 <div className="bar"><button onClick={()=>window.print()}>Print this section</button><button onClick={()=>{if(confirm("Clear all quote and renewal entries?")){set({});setInternational({})}}}>Clear all entries</button>
 <a href="https://www.fca.org.uk/consumers/fca-firm-checker" target="_blank" rel="noreferrer">Check a firm with the FCA ↗</a><a href="/blog/compare-cover">How to compare quotes</a></div></main>
}

type Values=Record<string,string>
export function changeDetails(info:Values,kind:string,key:string,value:string){
 const keep=Object.fromEntries(Object.entries(info).filter(([name])=>!name.startsWith(kind+"Quote:")))
 return {...keep,[kind+"Vehicle:"+key]:value}
}
export function changeCost(premium:string,fee:string,credit:boolean){
 const p=amount(premium),f=amount(fee)
 return p===null||f===null?null:f+(credit?-p:p)
}
function Vehicle({info,set,kind}:{info:Values;set:(v:Values)=>void;kind:Cover}){
 const v=kind+"Vehicle:",q=kind+"Quote:"
 const val=(key:string)=>info[v+key]||""
 const quote=(key:string)=>info[q+key]||""
 const update=(key:string,value:string)=>set({...info,[q+key]:value,[q+"review"]:"",[q+"ref"]:reference("INS")})
 const fields=["Current vehicle","Replacement make, model and year","Effective date and time","Annual mileage","Vehicle use","Other changes"]
 const ready=fields.every(x=>val(x).trim())&&Number.isInteger(Number(val(fields[3])))&&Number(val(fields[3]))>0
 const total=changeCost(quote("adjustment"),quote("fee"),quote("direction")==="credit")
 const complete=total!==null&&quote("provider").trim()&&quote("direction")
 return <>
 <h2>Change a vehicle · {kind}</h2>
 <p>Prepare a change at any time. Use sample details only. Changing any of these answers clears the previous quote. Your insurer decides whether the replacement can be covered.</p>
 <div className="cards"><article><h2>1. Replacement details</h2>
 {fields.map((x,i)=><label key={x}>{x}
 {i===4?<select value={val(x)} onChange={e=>set(changeDetails(info,kind,x,e.target.value))}><option value="">Select use</option>{["Personal","Commuting","Business","Delivery","Other"].map(o=><option key={o}>{o}</option>)}</select>:
 <input type={i===2?"datetime-local":i===3?"number":"text"} min={i===3?1:undefined} maxLength={100} placeholder={i===5?"Drivers, parking, modifications or none":"Use sample data"} value={val(x)} onChange={e=>set(changeDetails(info,kind,x,e.target.value))}/>}</label>)}
 </article>
 <article><h2>2. Get a fresh quote</h2>
 <p>Contact your insurer through your policy documents. Confirm vehicle use, mileage, drivers, parking, modifications and the handover time. Ask for the adjustment for the remaining policy period and any separate fee.</p>
 {!ready?<output>Complete the vehicle details first. Enter a positive whole number for mileage.</output>:<>
 <label>Provider or sample quote label<input maxLength={80} value={quote("provider")} onChange={e=>update("provider",e.target.value)}/></label>
 <label>Premium adjustment<select value={quote("direction")} onChange={e=>update("direction",e.target.value)}><option value="">Select outcome</option><option value="charge">Additional premium or no change</option><option value="credit">Premium credit</option></select></label>
 <label>Adjustment before fees (£)<input inputMode="decimal" value={quote("adjustment")} onChange={e=>update("adjustment",e.target.value)}/></label>
 <label>Separate admin fee (£) · enter 0 if none<input inputMode="decimal" value={quote("fee")} onChange={e=>update("fee",e.target.value)}/></label>
 <output>{total===null||!complete?"Enter the new quote figures.":total===0?"No net change":(total>0?"Extra cost · ":"Net credit · ")+money(Math.abs(total))}</output>
 {complete&&<small className="kv-reference">Quote reference <b>{quote("ref")}</b></small>}
 <button disabled={!complete} onClick={()=>set({...info,[q+"review"]:"yes"})}>Review change</button></>}
 </article></div>
 {ready&&complete&&quote("review")==="yes"&&<article><h2>3. Proposed change only</h2><p>{val(fields[0])} → {val(fields[1])} · {val(fields[2]).replace("T"," ")}</p>
 <p>Confirm the final price and effective time with your insurer. Check your updated certificate before driving the replacement. No policy has been changed or cover issued here.</p>
 <button type="button" onClick={async()=>{
  const {downloadCSV}=await import("./lib/planning")
  downloadCSV("kinseso-"+quote("ref"),[
   ["Planning only","No cover or policy change"],["Quote reference",quote("ref")],["Cover type",kind],
   ...fields.map(f=>[f,val(f)]),["Provider",quote("provider")],["Premium adjustment",quote("direction")],
   ["Adjustment before fees (GBP)",quote("adjustment")],["Admin fee (GBP)",quote("fee")],
   ["Net change (GBP) • negative is credit",((total??0)/100).toFixed(2)]
  ])
 }}>Download vehicle change quote CSV</button>
 <button onClick={()=>set(Object.fromEntries(Object.entries(info).filter(([name])=>!name.startsWith(v)&&!name.startsWith(q))))}>Start another change</button></article>}
 </>
}
