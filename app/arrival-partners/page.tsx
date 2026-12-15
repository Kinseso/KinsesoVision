"use client"
import {useState} from "react"
import {organisations,fields} from "../../trust/lib/arrival-sandbox"
import styles from "../Showcase.module.css"

export default function ArrivalPartners(){
 const [index,pick]=useState(0)
 const [scope,select]=useState<string[]>(["alias"])
 const [preview,show]=useState(false)
 const [message,say]=useState("")
 const values=["Sample 01","Unverified","Yes"]
 function example(){
  if(!preview||!scope.length)return
  const record={
   version:1,sandbox:true,recipient:organisations[index],purpose:"Gateway referral",
   fields:Object.fromEntries(fields.flatMap((field,i)=>scope.includes(field)?[[field,values[i]]]:[])),
   identityVerified:false,checkIn:false,borderClearance:false,transmission:"none"
  }
  const a=document.createElement("a")
  a.href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:"application/json"}))
  a.download="arrivalid-synthetic-example.json"
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  say("Sample download requested. No information sent to a partner.")
 }
 return <main className="suite">
  <span className={styles.badge}>Partner sandbox · no external connection</span>
  <h1>ArrivalID partner preview</h1>
  <p>Inspect a fictional referral. No travel document is issued. An airline or border officer cannot use this page to check someone in, stamp a passport or decide entry.</p>
  <div className={styles.split}>
   <article>
    <h2>Choose a test recipient</h2>
    <label>Partner type<select value={index} onChange={e=>{pick(Number(e.target.value));show(false);say("")}}>
     {organisations.map((org,i)=><option key={org} value={i}>{org}</option>)}
    </select></label>
    <p>{["Airline check-in needs an authorised carrier connection and travel document checks.","Airport immigration checks require the relevant border authority.","Seaport arrival checks require the relevant maritime and border authorities."][index]}</p>
    <fieldset><legend>Example fields to include</legend>
    {fields.map(field=><label key={field} className="bar" style={{display:"flex"}}>
     <input type="checkbox" style={{flex:"none",minHeight:24,width:22}} checked={scope.includes(field)} onChange={e=>{
      select(e.target.checked?[...scope,field]:scope.filter(f=>f!==field));show(false);say("")
     }}/>{field}
    </label>)}</fieldset>
    <div className="bar">
     <button disabled={!scope.length||preview} onClick={()=>{show(true);say("Preview only. Nothing was sent.")}}>Preview selected fields</button>
     <button disabled={!preview} onClick={()=>{show(false);select([]);say("Preview cleared.")}}>Clear preview</button>
    </div>
    <output role="status">{message}</output>
   </article>
   <article>
    <small>SYNTHETIC DATA ONLY</small><h2>{organisations[index]}</h2>
    {preview?<dl className={styles.grid}>{fields.map((name,i)=>scope.includes(name)?<div key={name}><dt>{name}</dt><dd>{values[i]}</dd></div>:null)}</dl>:<p>Select fields and preview what a referral would contain.</p>}
    {preview&&<><p>For integration planning only. This unsigned example cannot be used as a credential.</p>
    <button onClick={example}>Download synthetic JSON</button></>}
    <details><summary>Before connecting a real partner</summary>
     <ul><li>Confirm the organisation, lawful purpose and permitted fields.</li>
     <li>Agree retention and deletion terms. Test consent expiry and withdrawal.</li>
     <li>Verify partner authentication, signed responses and audit records in an authorised test environment.</li></ul>
    </details>
    <p>No bank details, transaction history or credit score are collected or shared. These cannot establish a person's identity or permission to travel.</p>
    <p>Never enter real passport numbers, financial information or travel documents into this sandbox.</p>
    <div className="bar"><a href="/trust/app/arrival-id">ArrivalID consent settings</a><a href="/trust/app/gateway">Gateway checklist</a></div>
   </article>
  </div>
 </main>
}
