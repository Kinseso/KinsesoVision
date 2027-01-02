"use client"
import {useEffect,useRef,useState} from "react"
import KseeReminderDevice,{reminderLabel,type ReminderNotificationState} from "./KseeReminderDevice"
import {dueIsValid,validWorkspaceTitle,type WorkspaceItem} from "../../trust/lib/assistant-workspace"
const path="/api/v1/assistant/workspace"
type Snapshot={items:WorkspaceItem[];checked:number;notifications?:ReminderNotificationState}
export default function KseeWorkspace(){
 const [snapshot,show]=useState<Snapshot>(),[title,setTitle]=useState(""),[kind,setKind]=useState<"note"|"reminder">("note"),[date,setDate]=useState(""),[message,say]=useState(""),[busy,lock]=useState(false)
 const [device,setDevice]=useState("")
 const running=useRef(false),retry=useRef<{fingerprint:string;token:string}|null>(null)
 async function request(suffix="",body?:object){
  const response=await fetch(path+suffix,{cache:"no-store",credentials:"same-origin",signal:AbortSignal.timeout(20000),...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})})
  if(!response.ok){
   const error=await response.json().catch(()=>null)
   if(typeof error?.message==="string"&&response.status>=400&&response.status<500)throw Error(error.message)
   throw Error(response.status===401||response.status===403?"Sign in again to access your personal workspace.":response.status===409?"Workspace changed or full. Refresh before retrying.":"Workspace request not confirmed. Refresh before retrying.")
  }
  return (await response.json()).data
 }
 async function check(){show(await request() as Snapshot)}
 async function run(fn:()=>Promise<void>){
  if(running.current)return
  running.current=true;lock(true);say("")
  try{await fn()}catch(error){say(error instanceof Error?error.message:"Request not confirmed.")}
  finally{running.current=false;lock(false)}
 }
 useEffect(()=>{void run(check)},[])
 function save(){
  const due=kind==="reminder"?new Date(date).getTime():undefined
  if(!validWorkspaceTitle(title.trim())||due!==undefined&&!dueIsValid(due,Date.now())){say("Enter a short non-sensitive title and, for reminders, a future date within one year.");return}
  const input={title:title.trim(),kind,...(due!==undefined?{due}:{})}
  void run(async()=>{
   const fingerprint=JSON.stringify(input)
   const token=retry.current?.fingerprint===fingerprint?retry.current.token:crypto.randomUUID()
   retry.current={fingerprint,token}
   const item=await request("/save",{...input,token}) as WorkspaceItem
   show(old=>({...old,items:[item,...(old?.items||[]).filter(x=>x.id!==item.id)],checked:Date.now()}))
   retry.current=null;setTitle("");setDate("");say("Saved privately in your account.")
  })
 }
 function action(item:WorkspaceItem,verb:"complete"|"forget"){
  if(verb==="forget"&&!window.confirm("Remove this private workspace item?"))return
  void run(async()=>{
   const result=await request("/"+verb,{id:item.id})
   show(old=>old?{...old,items:verb==="forget"?old.items.filter(x=>x.id!==item.id):old.items.map(x=>x.id===item.id?result:x)}:old)
   say(verb==="forget"?"Removed from your active workspace.":"Reminder marked complete.")
   try{await check()}catch{/* Item outcome is already confirmed. */}
  })
 }
 const notifications=snapshot?.notifications,connected=notifications?.devices.some(x=>x.id===device)
 function schedule(item:WorkspaceItem){
  if(!connected||!window.confirm("Schedule a generic notification for this private reminder on this device?"))return
  void run(async()=>{
   await request("/schedule-notification",{id:item.id,device,consent:true})
   const refreshed=await request() as Snapshot;show(refreshed)
   say(reminderLabel(refreshed.notifications?.jobs.find(j=>j.id===item.id)))
  })
 }
 function cancelNotice(item:WorkspaceItem){
  void run(async()=>{await request("/cancel-notification",{id:item.id});const refreshed=await request() as Snapshot;show(refreshed);say(reminderLabel(refreshed.notifications?.jobs.find(j=>j.id===item.id)))})
 }
 return <section aria-label="KSEE private workspace">
  <div className="kh-log" aria-live="polite">
   <p><strong>Private notes and reminders</strong>{"\n"}Save information you want KSEE to retain in your account. Notes are never automatically sent to a model. Reminders show as due when you open or refresh this workspace. {notifications?.enabled?"You can explicitly schedule an optional generic device notification.":"Background device delivery is not active here."}</p>
   {snapshot?.items.length===0&&<p>No saved notes or reminders.</p>}
   {snapshot?.items.map(item=><div className="kh-task" key={item.id}>
    <p><strong>{item.title}</strong>{"\n"}{item.kind==="note"?"Private note":item.status==="done"?"Reminder completed":(item.due||0)<=(snapshot?.checked||0)?"Due now":"Upcoming reminder"}{item.due!==undefined&&" · "+new Date(item.due).toLocaleString()}</p>
    <div className="kh-tools">{item.kind==="reminder"&&item.status==="open"&&<button type="button" disabled={busy} onClick={()=>action(item,"complete")}>Mark complete</button>}
    <button type="button" disabled={busy} onClick={()=>action(item,"forget")}>Remove item</button></div>
    {item.kind==="reminder"&&item.status==="open"&&notifications&&<><small>{reminderLabel(notifications.jobs.find(j=>j.id===item.id))}</small><div className="kh-tools">
     {notifications.enabled&&connected&&!["attempted","accepted","failed"].includes(notifications.jobs.find(j=>j.id===item.id)?.status||"")&&<button type="button" disabled={busy} onClick={()=>schedule(item)}>Schedule or retry device notification</button>}
     {["pending","queued"].includes(notifications.jobs.find(j=>j.id===item.id)?.status||"")&&<button type="button" disabled={busy} onClick={()=>cancelNotice(item)}>Cancel device notification</button>}
    </div></>}
   </div>)}
  </div>
  <div className="kh-tools"><button type="button" disabled={busy} onClick={()=>void run(check)}>Refresh workspace</button></div>
  <KseeReminderDevice state={notifications} busy={busy} request={request} refresh={check} run={run} onDevice={setDevice}/>
  {message&&<p role="status">{message}</p>}
  <form className="kh-workspace-form" onSubmit={e=>{e.preventDefault();save()}}>
   <label>Item type <select value={kind} disabled={busy} onChange={e=>setKind(e.target.value==="reminder"?"reminder":"note")}><option value="note">Private note</option><option value="reminder">Reminder</option></select></label>
   <textarea rows={2} value={title} maxLength={120} aria-label="Private workspace title" onChange={e=>setTitle(e.target.value)} disabled={busy} placeholder="e.g. Prefer brief summaries"/>
   {kind==="reminder"&&<label>Due (local time) <input type="datetime-local" value={date} onChange={e=>setDate(e.target.value)} required disabled={busy}/></label>}
   <button disabled={busy||!snapshot||!title.trim()}>{busy?"Saving…":"Save private item"}</button>
  </form>
  <small>Use only non-sensitive notes. Never enter passwords, codes, payment information, medical records or identity documents.</small>
 </section>
}
