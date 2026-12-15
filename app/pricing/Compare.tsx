"use client"
import {useState,type ReactNode} from "react"
import styles from "./compare.module.css"

type Plan={
 id:string,name:string,pence:number,period:string,storageGB:number,cameras:number,days:number,
 images:number,team:number,advanced:boolean,analytics:string,priority:boolean,arrival:boolean,
 recording:boolean,creative:boolean,actions:ReactNode
}
const needs=[
 ["storageGB","Storage (GB)"],["cameras","Cameras"],["days","Retention (days)"],
 ["team","Team seats"],["images","Images per month"]
] as const

export default function Compare({plans}:{plans:Plan[]}){
 const [values,set]=useState<Record<string,string>>({})
 const invalid=needs.some(([key])=>values[key]&&!/^\d{1,5}$/.test(values[key]))
 const filtered=needs.some(([key])=>Number(values[key])>0)
 const matches=plans.filter(plan=>needs.every(([key])=>{
  const minimum=Number(values[key]||0)
  if(!minimum)return true
  if(key==="images"&&!plan.creative)return false
  if(["storageGB","cameras","days"].includes(key)&&!plan.recording)return false
  return plan[key]>=minimum
 }))
 if(!plans.length)return <p role="status">No subscriptions are currently listed.</p>
 return <div className={styles.compare}>
 <fieldset>
  <legend>What do you need?</legend>
  <p>Enter minimum amounts. Leave any field blank to compare all options for that feature.</p>
  <div className={styles.inputs}>{needs.map(([key,label])=><label key={key}>{label}
   <input inputMode="numeric" autoComplete="off" placeholder="Any" value={values[key]||""}
    aria-invalid={!!values[key]&&!/^\d{1,5}$/.test(values[key])}
    onChange={e=>set({...values,[key]:e.target.value})}/>
  </label>)}</div>
  <div className={styles.summary}>
   <output>{invalid?"Use whole numbers from 0 to 99999.":!filtered?"Showing all plans":matches.length?"Matching plans · "+matches.map(x=>x.name).join(", "):"No listed plan meets every minimum. Try lowering one or more amounts."}</output>
   <button type="button" onClick={()=>set({})}>Clear filters</button>
  </div>
 </fieldset>
 <div className={styles.grid}>{plans.map(p=>{
  const match=!invalid&&filtered&&matches.includes(p)
  return <section key={p.id} data-match={match}>
   <h2>{p.name}</h2>
   <p className={styles.price}>£{(p.pence/100).toFixed(2)} <span>/ {p.period}</span></p>
   {filtered&&!invalid&&<strong>{match?"Meets your minimums":"Below your minimums"}</strong>}
   <dl>
    <div><dt>Storage</dt><dd>{p.recording?p.storageGB+" GB":"—"}</dd></div>
    <div><dt>Cameras</dt><dd>{p.recording?p.cameras:"—"}</dd></div>
    <div><dt>Retention</dt><dd>{p.recording?p.days+" days":"—"}</dd></div>
    <div><dt>Team seats</dt><dd>{p.team||"—"}</dd></div>
    <div><dt>AI images / month</dt><dd>{p.creative?p.images:"—"}</dd></div>
    <div><dt>Driving insights</dt><dd>{p.advanced?"Advanced":"Basic"}</dd></div>
    <div><dt>ArrivalID</dt><dd>{p.arrival?p.advanced?"Advanced":"Basic":"—"}</dd></div>
    <div><dt>Company analytics</dt><dd>{p.analytics==="none"?"—":p.analytics}</dd></div>
    <div><dt>Support</dt><dd>{p.priority?"Priority":"Standard"}</dd></div>
   </dl>
   {p.actions}
  </section>
 })}</div>
 </div>
}
