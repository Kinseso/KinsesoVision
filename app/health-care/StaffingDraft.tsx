"use client"
import {useState} from "react"
import {providerTypes,exampleRegions,registrationExamples,staffingRoles,shiftLengths,shiftDays,shiftWindows,requirementOptions,validProvider,staffingSummary,type ProviderDraft,type StaffingDraft} from "./staffing-draft"
import styles from "./StaffingDraft.module.css"
const providerInitial=():ProviderDraft=>({type:providerTypes[0],region:exampleRegions[0],registration:registrationExamples[0]})
const staffingInitial=():StaffingDraft=>({site:"Residential care home",role:staffingRoles[0],staff:1,hours:8,days:[],window:shiftWindows[0],requirements:[]})
export default function StaffingDraft(){
 const [provider,setProvider]=useState(providerInitial),[staffing,setStaffing]=useState(staffingInitial)
 const [review,setReview]=useState<"provider"|"staffing"|null>(null)
 const summary=staffingSummary(staffing)
 function changeProvider<K extends keyof ProviderDraft>(key:K,value:ProviderDraft[K]){setProvider(p=>({...p,[key]:value}));setReview(null)}
 function changeStaffing<K extends keyof StaffingDraft>(key:K,value:StaffingDraft[K]){setStaffing(p=>({...p,[key]:value}));setReview(null)}
 return <section id="care-staffing-example" className={styles.panel} aria-labelledby="care-staffing-heading">
  <h2 id="care-staffing-heading">Care organisations and temporary staffing</h2>
  <p><strong>Fictional practice only.</strong> Try registration and an agency staffing enquiry with sample choices. No account, provider registration, verification, worker matching, booking, payment or dispatch occurs. Nothing is sent or saved; do not enter real names or personal information.</p>
  <div className={styles.cards}>
   <article>
    <h3>Try a provider registration draft</h3>
    <p>Organisation name: Example care organisation (fictional). No provider is listed or approved.</p>
    <label>Example organisation type<select value={provider.type} onChange={e=>changeProvider("type",e.target.value as ProviderDraft["type"])}>{providerTypes.map(v=><option key={v}>{v}</option>)}</select></label>
    <label>Example organisation region<select value={provider.region} onChange={e=>changeProvider("region",e.target.value as ProviderDraft["region"])}>{exampleRegions.map(v=><option key={v}>{v}</option>)}</select></label>
    <label>Example registration position<select value={provider.registration} onChange={e=>changeProvider("registration",e.target.value as ProviderDraft["registration"])}>{registrationExamples.map(v=><option key={v}>{v}</option>)}</select></label>
    <p>Future manual review must confirm organisation identity, authority, service scope and applicable registration before any real access is granted. An agency that only introduces staff may have different requirements from a provider directing care.</p>
    <button disabled={!validProvider(provider)} onClick={()=>setReview("provider")}>Review sample registration</button>
    {review==="provider"&&<p role="status" className={styles.result}>Sample draft: {provider.type} · {provider.region} · {provider.registration}. Manual verification required before a real registration; not submitted or approved.</p>}
   </article>
   <article>
    <h3>Try a temporary staffing enquiry</h3>
    <p>Fictional care site only. Care homes and domiciliary providers could eventually request staff from verified agencies. Actual staff suitability and availability need human checks.</p>
    <label>Example staffing site<select value={staffing.site} onChange={e=>changeStaffing("site",e.target.value as StaffingDraft["site"])}>{providerTypes.slice(0,2).map(v=><option key={v}>{v}</option>)}</select></label>
    <label>Sample staff role<select value={staffing.role} onChange={e=>changeStaffing("role",e.target.value as StaffingDraft["role"])}>{staffingRoles.map(v=><option key={v}>{v}</option>)}</select></label>
    <div className={styles.grid}>
     <label>Sample staff per shift<select value={staffing.staff} onChange={e=>changeStaffing("staff",Number(e.target.value))}>{Array.from({length:10},(_,i)=>i+1).map(n=><option key={n}>{n}</option>)}</select></label>
     <label>Sample shift length<select value={staffing.hours} onChange={e=>changeStaffing("hours",Number(e.target.value) as StaffingDraft["hours"])}>{shiftLengths.map(n=><option key={n} value={n}>{n} hours</option>)}</select></label>
    </div>
    <label>Sample shift window<select value={staffing.window} onChange={e=>changeStaffing("window",e.target.value as StaffingDraft["window"])}>{shiftWindows.map(v=><option key={v}>{v}</option>)}</select></label>
    <fieldset><legend>Sample days (not real dates)</legend>{shiftDays.map(v=><label key={v}><input type="checkbox" checked={staffing.days.includes(v)} onChange={e=>changeStaffing("days",e.target.checked?[...staffing.days,v]:staffing.days.filter(x=>x!==v))}/>{v}</label>)}</fieldset>
    <fieldset><legend>Example requirements (not verified)</legend>{requirementOptions.map(v=><label key={v}><input type="checkbox" checked={staffing.requirements.includes(v)} onChange={e=>changeStaffing("requirements",e.target.checked?[...staffing.requirements,v]:staffing.requirements.filter(x=>x!==v))}/>{v}</label>)}</fieldset>
    <p aria-live="polite">{summary?summary.shiftCount+" sample shifts · "+summary.staffHours+" hypothetical staff-hours":"Choose sample days and at least one example requirement."}</p>
    <button disabled={!summary} onClick={()=>setReview("staffing")}>Review sample staffing enquiry</button>
    {review==="staffing"&&summary&&<div role="status" className={styles.result}><p>Sample enquiry: {staffing.staff} × {staffing.role} · {staffing.site} · {staffing.window} · {staffing.hours} hours each · {summary.staffHours} hypothetical staff-hours.</p><p>{staffing.days.join(", ")}. Requirements: {staffing.requirements.join("; ")}. No actual agency notified, no price quoted, no shift assigned.</p></div>}
   </article>
  </div>
  <button onClick={()=>{setProvider(providerInitial());setStaffing(staffingInitial());setReview(null)}}>Clear staffing examples</button>
 </section>
}
