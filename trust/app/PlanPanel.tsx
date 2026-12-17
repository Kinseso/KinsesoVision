"use client"
import {useEffect,useState} from "react"
import {api} from "./site"
import type {allowance} from "../../app/lib/business-settings"
type Limits=ReturnType<typeof allowance>

type Seat={id:string,label:string}
type Report={incidents:number,confirmed:number|null}
export default function PlanPanel({limits}:{limits:Limits}){
 const [team,setTeam]=useState<{seats:Seat[],reports:Seat[]}>({seats:[],reports:[]})
 const [stats,setStats]=useState<{result:Report,trend?:{day:string,clips:number,bytes:number}[]}>()
 const [note,say]=useState("")
 async function refresh(){
  setTeam(await api("team"))
  if(limits.analytics!=="none")setStats(await api("company"))
 }
 useEffect(()=>{
  let active=true
  Promise.all([api("team"),limits.analytics==="none"?undefined:api("company")])
   .then(([members,report])=>{if(active){setTeam(members);setStats(report)}})
   .catch(()=>{if(active)say("Unable to load reports.")})
  return ()=>{active=false}
 },[limits.analytics])
 async function change(id:string,body?:object){
  try{
   await api("team"+(id?"/"+id:""),body,id?"DELETE":"POST")
   await refresh()
   say("Team updated.")
  }catch(e){say((e as Error).message)}
 }
 return <>
  <h3>{limits.name} membership</h3>
  {limits.name==="Free pilot"?<p>Up to five cameras and 96 MB of recordings. Standard clips last seven days. Kept clips last up to 30 days.</p>:
    <p>{limits.cameras} cameras · {limits.days} days of recording retention · {limits.images} monthly image credits</p>}
  <a href="/pricing">Compare plans and manage your subscription</a>
  {limits.analytics!=="none"&&stats&&<section><h3>Company analytics</h3><p>{stats.result.incidents} incidents · {stats.result.confirmed??0} confirmed</p>
   {limits.analytics==="advanced"&&stats.trend&&<details><summary>Recording activity over the last 30 days</summary>
    {stats.trend.length===0&&<p>No verified recordings in this period.</p>}
    {stats.trend.map(row=><p key={row.day}>{row.day} · {row.clips} clips · {(row.bytes/1e6).toFixed(2)} MB</p>)}
   </details>}</section>}
  {(limits.team>0||team.seats.length>0)&&<section><h3>Team reports · {team.seats.length}/{limits.team} seats</h3>
   <p>Share incident counts only. Ask a team member for their recipient ID from Settings.</p>
   {team.seats.length<limits.team&&<form onSubmit={e=>{
    e.preventDefault()
    const values=new FormData(e.currentTarget)
    if(confirm("Share incident counts with this account?"))void change("",{label:values.get("label"),recipient:values.get("recipient")})
   }}>
    <label>Shared report name<input required maxLength={80} name="label"/></label>
    <label>Recipient ID<input required pattern="[a-f0-9]{64}" name="recipient"/></label>
    <button>Share counts</button>
   </form>}
   {team.seats.map(s=><p key={s.id}>{s.label} <button onClick={()=>change(s.id)}>Revoke</button></p>)}
  </section>}
  {team.reports.map(s=><p key={s.id}><button onClick={async()=>{
   try{const r=await api("company/"+s.id);say(r.incidents+" incidents · "+(r.confirmed??0)+" confirmed")}catch{say("Report unavailable.")}
  }}>View {s.label}</button> <button onClick={()=>change(s.id)}>Leave</button></p>)}
  <output>{note}</output>
 </>
}
