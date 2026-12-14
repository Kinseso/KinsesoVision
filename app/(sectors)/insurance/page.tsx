"use client"
import {useState} from "react"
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
export default function Insurance(){
 const [kind,pick]=useState<Cover>("Car"),[info,set]=useState<Record<string,string>>({}),[step,go]=useState("Compare")
 return <main className="suite">
 <small>UK INSURANCE　/　PLANNING TOOL</small><h1>Compare your cover</h1>
 <p>Use figures from quotes you already have. Kinseso does not recommend, arrange or sell policies here. Entries are temporary. Leave out personal, medical and payment details.</p>
 <div className="bar">{["Compare","Renewal","Claim preparation"].map(x=><button key={x} aria-pressed={step===x} onClick={()=>go(x)}>{x}</button>)}</div>
 <p className="print-cover">{kind} · {step}</p><label>Cover type<select value={kind} onChange={e=>pick(e.target.value as Cover)}>{Object.keys(covers).map(x=><option key={x}>{x}</option>)}</select></label>
 <article><h2>{kind} cover questions</h2>{covers[kind].map(x=><p key={x}>{x} — what does the policy include or exclude?</p>)}</article>
 {step==="Compare"?<><p>Enter either the full annual price or the initial payment, number of remaining instalments and amount of each. Include any extra fees once. Excess is shown separately.</p>
 <div className="cards">{["A","B","C"].map(letter=>{
 const key=kind+letter
 const val=(n:string)=>info[key+n]||""
 const field=(n:string,numeric=false)=><label key={n}>{n}<input inputMode={numeric?"decimal":"text"} maxLength={numeric?11:120} value={val(n)} onChange={e=>set({...info,[key+n]:e.target.value})}/></label>
 const split=val("mode")==="monthly",fees=amount(val("Other fees (£)")||"0"),first=amount(val("Initial payment (£)")),n=/^[0-9]{1,2}$/.test(val("Payments left"))?Number(val("Payments left")):0,each=amount(val("Each payment (£)"))
 const base=split?first!==null&&each!==null&&Number.isInteger(n)&&n>0&&n<=12?first+n*each:null:amount(val("Annual premium (£)"))
 return <article key={letter}><h2>Quote {letter}</h2>{field("Provider")}
 <label>Payment schedule<select value={val("mode")||"annual"} onChange={e=>set({...info,[key+"mode"]:e.target.value})}><option value="annual">Annual</option><option value="monthly">Instalments</option></select></label>
 {(split?["Initial payment (£)","Payments left","Each payment (£)"]:["Annual premium (£)"]).map(x=>field(x,true))}
 {field("Other fees (£)",true)}<output>{base===null||fees===null?"Enter valid prices to see the total":"Total for the year · "+money(base+fees)}</output>
 {field("Total excess per claim")}{field("Limits and exclusions")}{field("Optional extras")}</article>
 })}</div></>:step==="Renewal"?<article><h2>Before renewal</h2><p>Check the renewal date, automatic renewal setting and cancellation charges in your documents. Compare equivalent cover, excesses and the total payable. Confirm the replacement start date before ending existing cover.</p><label>Renewal date<input type="date" value={info[kind+"date"]||""} onChange={e=>set({...info,[kind+"date"]:e.target.value})}/></label></article>:
 <article><h2>Prepare for a claim</h2><p>Use the claims contact in your policy documents. Check the reporting deadline and ask which evidence to provide. Keep the original files and a record of conversations. This page cannot submit a claim.</p><a href="/trust/app/incidents">Review test incidents</a> · <a href="/trust/app/evidence">Open test evidence vault</a></article>}
 <div className="bar"><button onClick={()=>window.print()}>Print this section</button><button onClick={()=>{if(confirm("Clear all quote and renewal entries?"))set({})}}>Clear all entries</button>
 <a href="https://www.fca.org.uk/consumers/fca-firm-checker" target="_blank" rel="noreferrer">Check a firm with the FCA ↗</a><a href="/blog/compare-cover">How to compare quotes</a></div></main>
}
