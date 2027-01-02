"use client"
import {useEffect,useState,useRef,useMemo} from "react"
import {useSession} from "next-auth/react"
import {offsetChoices,shiftSchema,calculate,duration,periodSchema,type ShiftData,type ShiftRecord,type Interval,type Period,type Command} from "./shifts"
import styles from "./StaffShifts.module.css"
type Point=Interval["start"]
type EntryInput={start:Point;end:Point;paidBreak:string;unpaidBreak:string}
type Draft={id:string;revision:number;zone:string;rota:boolean;worked:boolean;scheduled:EntryInput;actual:EntryInput;approved:string}
type Report={entries:ShiftRecord[];totals:{scheduled:number;actual:number;approved:number;actualWithApproval:number;approvedCount:number;extra:number;unrecorded:number;rotaDifference:number;approvalDifference:number|null};period:Period}
const endpoint="/api/v1/staff-shifts"
const blank=():EntryInput=>({start:{local:"",offset:""},end:{local:"",offset:""},paidBreak:"0",unpaidBreak:"0"})
const initial=():Draft=>({id:"",revision:0,zone:"UTC",rota:true,worked:true,scheduled:blank(),actual:blank(),approved:""})
const fromInterval=(v:Interval|null):EntryInput=>v?{...v,paidBreak:String(v.paidBreak),unpaidBreak:String(v.unpaidBreak)}:blank()
const asNumber=(v:string)=>/^\d+$/.test(v)?Number(v):NaN
const asInterval=(v:EntryInput)=>({...v,paidBreak:asNumber(v.paidBreak),unpaidBreak:asNumber(v.unpaidBreak)})
const effective=(draft:Draft)=>shiftSchema.safeParse({zone:draft.zone,scheduled:draft.rota?asInterval(draft.scheduled):null,actual:draft.worked?asInterval(draft.actual):null,approved:draft.worked&&draft.approved!==""?asNumber(draft.approved):null})
const freshPoint=(local:string,zone:string):Point=>{const values=offsetChoices(local,zone);return {local,offset:values.length===1?values[0]:""}}
function dateOnly(d:Date){return d.toISOString().slice(0,10)}
const firstPeriod=():Period=>{const now=new Date();return {from:dateOnly(new Date(now.getTime()-30*86400000)),to:dateOnly(now)}}
function query(period:Period){return new URLSearchParams(period).toString()}
function PointInput({label,value,zone,onChange}:{label:string;value:Point;zone:string;onChange:(point:Point)=>void}){
 const options=useMemo(()=>offsetChoices(value.local,zone),[value.local,zone])
 return <div className={styles.point}>
  <label>{label} local date and time<input type="datetime-local" value={value.local} required onChange={e=>onChange(freshPoint(e.target.value,zone))}/></label>
  <label>{label} UTC offset<select required value={value.offset} onChange={e=>onChange({...value,offset:e.target.value})}>
   <option value="">Choose offset</option>{options.map(offset=><option key={offset}>{offset}</option>)}
  </select></label>
  {value.local&&!options.length&&<p role="alert">No valid instant for this local time and time zone. Check the date/time; clock changes may skip an hour.</p>}
  {options.length>1&&<p>Clock change: this time occurs twice. Choose the UTC offset that matches your record.</p>}
 </div>
}
function IntervalInput({legend,value,zone,onChange}:{legend:string;value:EntryInput;zone:string;onChange:(value:EntryInput)=>void}){
 const calculated=calculate(asInterval(value),zone)
 return <fieldset className={styles.interval}><legend>{legend}</legend>
  <PointInput label={legend+" start"} value={value.start} zone={zone} onChange={start=>onChange({...value,start})}/>
  <PointInput label={legend+" end"} value={value.end} zone={zone} onChange={end=>onChange({...value,end})}/>
  <div className={styles.grid}>
   <label>{legend} paid break minutes<input type="number" min={0} max={2160} step={1} required value={value.paidBreak} onChange={e=>onChange({...value,paidBreak:e.target.value})}/></label>
   <label>{legend} unpaid break minutes<input type="number" min={0} max={2160} step={1} required value={value.unpaidBreak} onChange={e=>onChange({...value,unpaidBreak:e.target.value})}/></label>
  </div>
  <p>{calculated?"Elapsed "+duration(calculated.elapsed)+" · net "+duration(calculated.net):"Enter valid start, end (include next date for overnight) and break minutes."}</p>
 </fieldset>
}
function Details({data}:{data:ShiftData}){
 return <div><p>Time zone: {data.zone}{data.actual&&!data.scheduled?" · Extra shift (no rota entry)":data.scheduled&&!data.actual?" · No actual shift recorded":""}</p>
  {(["scheduled","actual"] as const).map(key=>{
   const v=data[key],c=v&&calculate(v,data.zone)
   return v&&c?<div key={key}><strong>{key==="scheduled"?"Scheduled":"Actual"}</strong>: {v.start.local.replace("T"," ")} {v.start.offset} → {v.end.local.replace("T"," ")} {v.end.offset}<br/>
    Net {duration(c.net)} (paid break {v.paidBreak} min; unpaid break {v.unpaidBreak} min)</div>:null
  })}
  {data.scheduled&&data.actual&&<p>Actual minus scheduled: {duration(calculate(data.actual,data.zone)!.net-calculate(data.scheduled,data.zone)!.net)}</p>}
  {data.approved!==null&&data.actual&&<p>Self-entered approved: {duration(data.approved)} · Actual minus approved: {duration(calculate(data.actual,data.zone)!.net-data.approved)}</p>}
 </div>
}
export default function StaffShifts(){
 const {status,data}=useSession()
 if(status==="loading")return <p role="status">Checking account…</p>
 if(status!=="authenticated")return <section><h2>Private staff shift ledger</h2><p>Sign in to keep your own rota and worked-time records.</p><a href="/login">Sign in</a></section>
 const user=data.user as {id?:string;staffVerified?:boolean;adminVerified?:boolean;chiefVerified?:boolean}|undefined
 if(!user?.id||user.staffVerified||user.adminVerified||user.chiefVerified)return <p>Switch to your personal member session to use this private ledger.</p>
 return <Ledger key={user.id} owner={user.id}/>
}
function Ledger({owner}:{owner:string}){
 const [draft,set]=useState(initial),[period,dates]=useState(firstPeriod),[report,load]=useState<Report|null>(null)
 const [busy,lock]=useState(false),[message,say]=useState(""),[error,issue]=useState("")
 const [sessionLost,loseSession]=useState(false)
 const isMounted=useRef(true),id=useRef("")
 useEffect(()=>{isMounted.current=true;try{
   const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC"
   set(old=>({...old,zone}))
  }catch{};void refresh(firstPeriod());return ()=>{isMounted.current=false}},[])
 function invalidate(){if(!isMounted.current)return;loseSession(true);load(null);reset();issue("");}
 function changedSession(status:number,message?:string){return status===401||status===403||(status===409&&message==="Your session changed. Reload before continuing.")}
 async function refresh(p:Period){
  lock(true);issue("")
  try{
   const parsed=periodSchema.parse(p)
   const result=await fetch(endpoint+"?"+query(parsed),{cache:"no-store",credentials:"same-origin",headers:{"x-kv-shift-session":owner}})
   const body=await result.json()
   if(changedSession(result.status,body.message)){invalidate();return}
   if(!result.ok)throw Error(body.message||"Ledger unavailable.")
   if(isMounted.current)load(body)
  }catch(e){if(isMounted.current)issue(e instanceof Error?e.message:"Ledger unavailable.")}
  finally{if(isMounted.current)lock(false)}
 }
 function reset(){id.current="";set(old=>({...initial(),zone:old.zone}));say("")}
 function setZone(zone:string){set(old=>({...old,zone,
   scheduled:{...old.scheduled,start:freshPoint(old.scheduled.start.local,zone),end:freshPoint(old.scheduled.end.local,zone)},
   actual:{...old.actual,start:freshPoint(old.actual.start.local,zone),end:freshPoint(old.actual.end.local,zone)}
  }))}
 async function mutate(command:Command){
  lock(true);issue("");say("")
  try{
   const result=await fetch(endpoint,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","x-kv-shift-session":owner},body:JSON.stringify(command)})
   const body=await result.json()
   if(changedSession(result.status,body.message)){invalidate();return}
   if(!result.ok)throw Error(body.message||"Could not confirm change.")
   if(!isMounted.current)return
   reset();say(command.action==="delete"?"Entry and its revisions deleted.":"Entry saved. Review the period below.")
   await refresh(report?.period??period)
  }catch(e){if(isMounted.current)issue(e instanceof Error?e.message:"Could not confirm change. Refresh before retrying.")}
  finally{if(isMounted.current)lock(false)}
 }
 async function exportCsv(p:Period){
  if(busy)return
  lock(true);issue("")
  try{
   const res=await fetch(endpoint+"?"+query(p)+"&format=csv",{cache:"no-store",credentials:"same-origin",headers:{"x-kv-shift-session":owner}})
   if(res.status===401||res.status===403||res.status===409){invalidate();return}
   if(!res.ok)throw Error("Unable to export. Check your personal session and reload.")
   const blob=await res.blob()
   if(!isMounted.current)return
   const url=URL.createObjectURL(blob),link=document.createElement("a")
   link.href=url;link.download="private-shift-ledger.csv";link.click()
   setTimeout(()=>URL.revokeObjectURL(url),60000)
  }catch(e){if(isMounted.current)issue(e instanceof Error?e.message:"Unable to export.")}
  finally{if(isMounted.current)lock(false)}
 }
 const parsed=effective(draft),selected=report?.period
 if(sessionLost)return <section role="alert"><p>Your account session changed. Private information has been cleared from this view. Reload before continuing.</p><button type="button" onClick={()=>window.location.reload()}>Reload private ledger</button></section>
 return <section className={styles.ledger} aria-labelledby="staff-shifts-heading">
  <h2 id="staff-shifts-heading">My private rota and worked hours</h2>
  <p>Track scheduled shifts, actual time and any extra shifts or approved minutes you have recorded separately. These are personal, manual records, not a verified timesheet, payroll decision or legal assessment. No employer, resident, patient, GPS or manager data is collected, and nothing is sent outside your account. Entries and previous versions remain until you delete them or your account is fully erased. Closing sign-in is not the same as account erasure.</p>
  <p>Keep paid break minutes within your net time; only unpaid minutes are deducted. Include the actual end date for overnight shifts. Enter local times and verify the UTC offset; do not guess during a clock change.</p>
  <form onSubmit={e=>{e.preventDefault();if(busy||!parsed.success)return
   if(draft.id)void mutate({action:"edit",id:draft.id,revision:draft.revision,data:parsed.data})
   else{if(!id.current)id.current=crypto.randomUUID();void mutate({action:"create",id:id.current,data:parsed.data})}
  }}>
   <h3>{draft.id?"Amend shift (prior versions retained)":"Add shift"}</h3>
   <label>IANA time zone<input list="shift-zones" value={draft.zone} maxLength={80} onChange={e=>setZone(e.target.value)} required/></label>
   <datalist id="shift-zones">{["UTC","Europe/London","Europe/Amsterdam","Europe/Stockholm","Europe/Paris","Africa/Lagos","America/Toronto","America/New_York","Australia/Sydney","Asia/Kolkata"].map(zone=><option key={zone}>{zone}</option>)}</datalist>
   <label className={styles.toggle}><input type="checkbox" checked={draft.rota} onChange={e=>set({...draft,rota:e.target.checked})}/>Scheduled shift</label>
   {draft.rota&&<IntervalInput legend="Scheduled" value={draft.scheduled} zone={draft.zone} onChange={scheduled=>set({...draft,scheduled})}/>}
   <label className={styles.toggle}><input type="checkbox" checked={draft.worked} onChange={e=>set({...draft,worked:e.target.checked})}/>Actual worked shift</label>
   {draft.worked&&<IntervalInput legend="Actual" value={draft.actual} zone={draft.zone} onChange={actual=>set({...draft,actual})}/>}
   {draft.worked&&<label>Approved minutes (optional, enter from your own record)<input type="number" min={0} max={2160} step={1} value={draft.approved} onChange={e=>set({...draft,approved:e.target.value})}/></label>}
   <div className={styles.buttons}><button type="submit" disabled={busy||!parsed.success}>{draft.id?"Save amendment":"Save shift"}</button><button type="button" disabled={busy} onClick={reset}>Clear draft</button></div>
   <p role="status">{busy?"Working…":message}</p>
   {error&&<p role="alert">{error}</p>}
  </form>
  <h3>Period review</h3>
  <form onSubmit={e=>{e.preventDefault();void refresh(period)}}>
    <div className={styles.grid}><label>From date<input type="date" required value={period.from} onChange={e=>dates({...period,from:e.target.value})}/></label>
    <label>To date (inclusive)<input type="date" required value={period.to} onChange={e=>dates({...period,to:e.target.value})}/></label></div>
    <button disabled={busy||!periodSchema.safeParse(period).success}>Review period</button>
  </form>
  {report&&selected&&<>
   <p>Showing {selected.from} to {selected.to}. Each scheduled or actual shift counts in the period containing its own local start date (overnight hours are not split).</p>
   <dl className={styles.grid}>
    <div><dt>Scheduled net</dt><dd>{duration(report.totals.scheduled)}</dd></div><div><dt>Actual net</dt><dd>{duration(report.totals.actual)}</dd></div>
    <div><dt>Actual minus scheduled</dt><dd>{duration(report.totals.rotaDifference)}</dd></div><div><dt>Extra shifts recorded</dt><dd>{report.totals.extra}</dd></div>
    <div><dt>Scheduled, actual not logged</dt><dd>{report.totals.unrecorded}</dd></div>
    <div><dt>Approved minutes entered</dt><dd>{report.totals.approvedCount?duration(report.totals.approved):"Not entered"}</dd></div>
    <div><dt>Actual minus approved (only entries with approved time)</dt><dd>{report.totals.approvalDifference===null?"Not available":duration(report.totals.approvalDifference)}</dd></div>
   </dl>
   <button type="button" className={styles.export} disabled={busy} onClick={()=>void exportCsv(selected)}>Download my records and revisions (CSV)</button>
   <p>The export contains shift times and previous versions. Keep it private and compare against official rota, clock and approved records. Differences are not evidence of an employer's wrongdoing on their own.</p>
   {!report.entries.length&&<p>No shifts in this period.</p>}
   {report.entries.map(row=><article key={row.id} className={styles.entry}>
    <h4>Shift · {(row.data.actual??row.data.scheduled)!.start.local.slice(0,10)} · revision {row.revision}</h4>
    <Details data={row.data}/>
    <p>Saved {row.changed} (UTC)</p>
    {row.history.length>0&&<details><summary>Earlier revisions ({row.history.length})</summary>{row.history.map(v=><div key={v.revision}><h5>Revision {v.revision} · {v.changed} (UTC)</h5><Details data={v.data}/></div>)}</details>}
    <div className={styles.buttons}>
     <button disabled={busy} onClick={()=>{id.current="";set({id:row.id,revision:row.revision,zone:row.data.zone,rota:!!row.data.scheduled,worked:!!row.data.actual,scheduled:fromInterval(row.data.scheduled),actual:fromInterval(row.data.actual),approved:row.data.approved===null?"":String(row.data.approved)});document.getElementById("staff-shifts-heading")?.scrollIntoView()}}>Amend shift</button>
     <button disabled={busy} onClick={()=>{if(confirm("Delete this shift and every prior version from this ledger? This cannot be undone."))void mutate({action:"delete",id:row.id,revision:row.revision})}}>Delete shift</button>
    </div>
   </article>)}
  </>}
 </section>
}
