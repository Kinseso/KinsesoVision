"use client"
import {useEffect,useState} from "react"

const scope="/trust/reminders/"
export type ReminderNotificationState={
 enabled:boolean;publicKey:string
 devices:{id:string;until:number}[]
 jobs:{id:string;status:"pending"|"queued"|"attempted"|"accepted"|"failed"|"cancelled";due:number;stage:number;device:string;at?:number}[]
}
type Props={state?:ReminderNotificationState;busy:boolean;request:(suffix?:string,body?:object)=>Promise<any>;refresh:()=>Promise<void>;run:(fn:()=>Promise<void>)=>Promise<void>;onDevice:(id:string)=>void}
async function browserDevice(sub?:PushSubscription|null){
 if(!sub)return ""
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(sub.endpoint))
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("")
}
async function existing(){
 const reg=await navigator.serviceWorker.getRegistration(scope)
 if(reg&&new URL(reg.scope).pathname===scope)return reg.pushManager.getSubscription()
}
async function registration(){
 const reg=await navigator.serviceWorker.register(scope+"sw.js",{scope})
 if(!reg.active){
  const sw=reg.installing||reg.waiting
  if(!sw)throw Error("Reminder browser worker unavailable")
  await new Promise<void>((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error("Reminder browser worker unavailable")),12000)
   const check=()=>{if(sw.state==="activated"){clearTimeout(timer);sw.removeEventListener("statechange",check);resolve()}}
   sw.addEventListener("statechange",check);check()
  })
 }
 return reg
}

export function reminderLabel(job:ReminderNotificationState["jobs"][number]|undefined){
 return !job?"Background delivery not scheduled":job.status==="pending"?"Scheduling not yet confirmed":job.status==="queued"?"Background checkpoint queued":job.status==="attempted"?"Delivery attempted; result unknown":job.status==="accepted"?"Accepted by browser push service":job.status==="failed"?"Delivery not confirmed": "Background delivery cancelled"
}
export default function KseeReminderDevice({state,busy,request,refresh,run,onDevice}:Props){
 const [supported,setSupported]=useState(false),[id,setId]=useState("")
 const current=state?.devices.find(x=>x.id===id)
 useEffect(()=>{
  let gone=false
  const ok=window.isSecureContext&&"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window
  setSupported(ok)
  if(ok)existing().then(browserDevice).then(key=>{if(!gone){setId(key);onDevice(key)}}).catch(()=>{})
  return ()=>{gone=true}
 },[])
 function connect(){
  if(!supported||!state?.enabled)return
  if(!window.confirm("Enable private reminder notifications on this browser? Generic reminders may appear even after you sign out. Use only a private device."))return
  void run(async()=>{
   if(await Notification.requestPermission()!=="granted")throw Error("Allow notifications in your browser or phone settings.")
   const reg=await registration()
   const key=Uint8Array.from(atob(state.publicKey.replace(/-/g,"+").replace(/_/g,"/")+"="),c=>c.charCodeAt(0))
   let sub=await reg.pushManager.getSubscription()
   const previous=sub?.options?.applicationServerKey
   if(sub&&previous&&new Uint8Array(previous).toString()!==key.toString()){await sub.unsubscribe();sub=null}
   sub??=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})
   const exported=sub.toJSON()
   if(!exported.keys?.auth||!exported.keys?.p256dh)throw Error("Browser subscription unavailable")
   await request("/connect-notification",{consent:true,subscription:{endpoint:sub.endpoint,keys:{auth:exported.keys.auth,p256dh:exported.keys.p256dh}}})
   const hash=await browserDevice(sub);setId(hash);onDevice(hash);await refresh()
  })
 }
 function disconnect(all:boolean){
  if(!state||!window.confirm(all?"Disconnect all KSEE reminder devices?":"Disconnect this KSEE reminder device?"))return
  void run(async()=>{
   await request("/disconnect-notification",{device:all?"all":id})
   if(current)await existing().then(s=>s?.unsubscribe()).catch(()=>{})
   setId("");onDevice("");await refresh()
  })
 }
 return <div className="kh-task" aria-label="Background reminder device">
  <p><strong>Background reminder notifications</strong></p>
  <small>Only selected reminders use browser push. Titles stay private; the lock-screen message is generic. This is not an emergency alarm. Timing and delivery depend on the browser and OS.</small>
  {!state?.enabled?<p>Background scheduling is unavailable here. In-app due reminders still work.</p>:!supported?<p>Web Push is unavailable in this browser. On iPhone, add Kinseso to the Home Screen and open it there.</p>:<button type="button" disabled={busy} onClick={connect}>{current?"Renew reminder device":"Enable reminder notifications on this device"}</button>}
  {current&&<p>Connected until {new Date(current.until).toLocaleDateString()}</p>}
  {current&&<button type="button" disabled={busy} onClick={()=>disconnect(false)}>Disconnect reminder device</button>}
  {!!state?.devices.length&&<button type="button" disabled={busy} onClick={()=>disconnect(true)}>Disconnect all reminder devices</button>}
 </div>
}
