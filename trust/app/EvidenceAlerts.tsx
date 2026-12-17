"use client"
import {useEffect,useRef,useState} from "react"
import {ArrowUpRight,Bell,BellOff,CalendarClock,ShieldAlert} from "lucide-react"
import {alertChange,type Attention} from "../lib/evidence-alerts"
import styles from "./EvidenceAlerts.module.css"

const when=(time:number)=>new Date(time).toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})
const target=(id:string)=>"/trust/app/incidents#case-"+encodeURIComponent(id)
type Props={monitor:Attention & {moreDeadlines?:boolean};offline:boolean}
type State="off"|"asking"|"on"|"blocked"|"unsupported"

export default function EvidenceAlerts({monitor,offline}:Props){
 const [state,setState]=useState<State>("off")
 const [count,show]=useState(3)
 const [update,announce]=useState("")
 const last=useRef(monitor)
 const displayed=useRef<Notification|null>(null)
 const mounted=useRef(false)
 const rows=monitor.deadlines??[]
 function close(){
   const n=displayed.current
   if(n){n.onclick=null;n.close();displayed.current=null}
 }
 useEffect(()=>{
   mounted.current=true
   if(!window.isSecureContext||!("Notification" in window)||typeof Notification.requestPermission!=="function")setState("unsupported")
   else if(Notification.permission==="denied")setState("blocked")
   return ()=>{mounted.current=false;close()}
 },[])
 function notify(body:string,id:string|null=null){
   close()
   const notification=new Notification("TrustCloud",{body,tag:"trustcloud-review",silent:true})
   displayed.current=notification
   notification.onerror=()=>{if(mounted.current&&displayed.current===notification)setState("unsupported")}
   notification.onclick=()=>{
     window.focus()
     close()
     if(id)location.assign(target(id))
     else document.getElementById("monitor-heading")?.scrollIntoView()
   }
 }
 async function toggle(){
   if(state==="on"){close();setState("off");return}
   if(state!=="off"||offline)return
   setState("asking")
   try{
     const permission=await Notification.requestPermission()
     if(!mounted.current)return
     if(permission!=="granted"){setState(permission==="denied"?"blocked":"off");return}
     notify("Test notification. Keep this dashboard open.")
     setState("on")
   }catch{setState("unsupported")}
 }
 useEffect(()=>{
   if(offline)return
   const change=alertChange(last.current,monitor)
   last.current=monitor
   if(state==="on"&&Notification.permission!=="granted"){close();setState("blocked");return}
   if(!change)return
   const message=change.reason==="incident"?"New incident to review.":"Linked recordings need attention."
   announce(message)
   if(state==="on")try{notify(message,change.id)}catch{setState("unsupported")}
 },[monitor,offline,state])
 return <div className={styles.box}>
   <div className={styles.control}>
    {state!=="unsupported"&&state!=="blocked"&&<button type="button" disabled={state==="asking"||(offline&&state!=="on")} onClick={()=>void toggle()}>
      {state==="on"?<BellOff size={17} aria-hidden/>:<Bell size={17} aria-hidden/>}
      {state==="on"?"Stop browser alerts":state==="asking"?"Waiting for permission…":"Enable browser alerts"}
    </button>}
    <small role="status">{state==="unsupported"?"Browser notifications unavailable here. Check the dashboard for alerts.":
      state==="blocked"?"Notifications blocked. Allow them in your site settings and reload to try again.":
      state==="on"?"Browser alerts on for this tab. Closing or reloading the dashboard stops them.":
      "Show a test notification, then private reminders for new incidents and recording deadlines. No footage or names appear."}</small>
   </div>
   <div className={styles.head}><CalendarClock size={19} aria-hidden/><h4>Recording deadlines</h4></div>
   <small role="status">{offline?"Offline. Dates may have changed.":!monitor.deadlines?"Waiting for recording dates…":rows.length?
    "Cases with unavailable clips or recordings expiring within 72 hours. Open a case and choose Check recordings.":
    "No linked clips are listed as unavailable or due to expire within 72 hours."}</small>
   <span role="status" className={styles.sr}>{update}</span>
   {rows.slice(0,count).map(row=><a key={row.id} className={styles.entry} href={target(row.id)}>
     <div>
       <b>Case {row.id.slice(-6)} · {when(row.created)}</b>
       {row.due>0&&row.next&&<span>{row.due} of {row.total} expiring · first {when(row.next)}</span>}
       {row.missing>0&&<span><ShieldAlert size={15} aria-hidden/>{row.missing} of {row.total} expired or unavailable</span>}
     </div><ArrowUpRight size={19} aria-hidden/>
   </a>)}
   {rows.length>count&&<button type="button" onClick={()=>show(x=>x+5)}>Show more cases</button>}
   {monitor.moreDeadlines&&<small>Showing up to 50 cases. Review other cases in Incidents.</small>}
   {!!rows.length&&<small>Includes supporting clips. Dates alone cannot confirm file integrity. Keep a separate backup.</small>}
 </div>
}
