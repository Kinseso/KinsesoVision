"use client"
import {useEffect,useState,useRef} from "react"
import {useSession} from "next-auth/react"
import {blank,shifts,statuses,tasks,summarize,type Board,type SavedBoard,type Shift,type Status} from "@/trust/lib/care-operations"

const label:Record<Status,string>={"not-reviewed":"Not reviewed",ready:"Ready in the scenario","follow-up":"Follow-up in the scenario"}
const path="/api/v1/care-operations"
export default function CareOperations(){
 const {status,data}=useSession()
 const user=data?.user as {id?:string;staffVerified?:boolean;adminVerified?:boolean;chiefVerified?:boolean}|undefined
 return <main className="suite">
  <span className="text-teal-200 text-sm">PRIVATE REHEARSAL · FICTIONAL DATA ONLY</span>
  <h1>Care Operations Hub</h1>
  <p>Practise a structured, non-clinical shift handover before a real workplace deployment. No care home is connected.</p>
  <section className="rounded-xl border border-amber-300/60 p-4">
   <h2>Important boundaries</h2>
   <p>This is not a care record, clinical system, medication tool, resident monitoring, emergency channel, staff rota or formal safety check. Never enter or share real resident, staff or employer information. Use your organisation’s approved procedures and systems for all actual work.</p>
   <p>Only your personal member account can read or change its saved fictional rehearsal. No employer, team or care manager receives it. A saved rehearsal expires after 30 days and is cleared on your next visit; you can clear it immediately. Clearing removes the board; limited platform operation metadata may remain under the pilot privacy notice. Platform staff or administrator status does not confer care-provider permissions.</p>
  </section>
  {status==="loading"?<p role="status">Checking account…</p>:status!=="authenticated"||!user?.id?<p><a href="/login">Sign in to practise privately</a>.</p>:user.staffVerified||user.adminVerified||user.chiefVerified?<p role="alert">Switch to your personal Member profile to practise. Administrative roles do not grant access.</p>:<Rehearsal key={user.id} owner={user.id}/>}
  <p><a href="/health">Return to the Health Hub</a> · <a href="/trust/privacy">Pilot privacy notice</a></p>
 </main>
}
function Rehearsal({owner}:{owner:string}){
 const [ready,setReady]=useState(false),[accepted,setAccepted]=useState(false),[board,setBoard]=useState<Board>(blank),[saved,setSaved]=useState<SavedBoard|null>(null)
 const [message,setMessage]=useState(""),[busy,setBusy]=useState(false),[blocked,setBlocked]=useState(false)
 const request=useRef<AbortController|null>(null)
 async function api(method:"GET"|"PUT"|"DELETE",data?:Board){
  request.current?.abort()
  const controller=new AbortController()
  request.current=controller
  const res=await fetch(path+(method==="DELETE"&&saved?"?revision="+saved.revision:""),{
   method,cache:"no-store",credentials:"same-origin",signal:controller.signal,
   headers:{"x-kv-care-session":owner,...(method==="PUT"?{"content-type":"application/json"}:{})},
   body:method==="PUT"?JSON.stringify({...data,baseRev:saved?.revision??null}):undefined
  })
  const result=await res.json()
  if(!res.ok)throw Error(res.status===409?"The rehearsal or sign-in changed. Reload before continuing.":res.status===401||res.status===403?"Personal member access is required.":"Unable to access the rehearsal right now.")
  return result.data
 }
 useEffect(()=>{
  let active=true
  api("GET").then((result:SavedBoard|null)=>{
   if(!active)return
   setSaved(result);setBoard(result?{accepted:true,shift:result.shift,checks:[...result.checks]}:blank())
   setAccepted(!!result);setReady(true)
  }).catch(()=>{if(active){setMessage("Unable to load the rehearsal. Reload to try again.");setBlocked(true)}})
  return ()=>{active=false;request.current?.abort()}
 // Changing member identity remounts the rehearsal, preventing old state from being shown.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[owner])
 const count=summarize(board.checks)
 const dirty=JSON.stringify(board.checks)!==JSON.stringify(saved?.checks||blank().checks)||board.shift!==(saved?.shift||"day")
 async function save(){
  if(!ready||!accepted||busy||blocked)return
  setBusy(true);setMessage("")
  try{
   const result:SavedBoard=await api("PUT",board)
   setSaved(result);setBoard({accepted:true,shift:result.shift,checks:[...result.checks]});setMessage("Fictional rehearsal saved in your personal account.")
  }catch(e){setMessage(e instanceof Error?e.message:"Unable to save.");setBlocked(true)}
  finally{setBusy(false)}
 }
 async function clear(){
  if(busy||blocked||!saved||!confirm("Delete your saved fictional rehearsal?"))return
  setBusy(true);setMessage("")
  try{await api("DELETE");setSaved(null);setBoard(blank());setAccepted(false);setMessage("Saved rehearsal cleared. No workplace information was involved.")}
  catch(e){setMessage(e instanceof Error?e.message:"Unable to clear.");setBlocked(true)}
  finally{setBusy(false)}
 }
 return <section aria-label="Personal fictional shift rehearsal">
  <output role="status" aria-live="polite">{message}</output>
  {!ready&&!blocked?<p role="status">Loading your rehearsal…</p>:null}
  {blocked?<button onClick={()=>location.reload()}>Reload rehearsal</button>:null}
  {ready&&!blocked&&<>
   {!saved&&<label style={{display:"flex",alignItems:"start"}}>
    <input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)} style={{flex:"none",minHeight:24,width:24}}/>
    I understand this is a fictional practice workspace and not an approved care-home record. Save only my chosen sample states.
   </label>}
   <fieldset disabled={!accepted||busy}>
    <legend>Practice shift and sample operations checklist</legend>
    <label>Fictional shift<select value={board.shift} onChange={e=>setBoard({...board,shift:e.target.value as Shift})}>{shifts.map(s=><option key={s} value={s}>{s}</option>)}</select></label>
    <div className="cards">
     {tasks.map((task,i)=><article key={task.id}>
      <h2>{task.label}</h2>
      <label>Scenario status<select aria-label={task.label+" status"} value={board.checks[i]} onChange={e=>{
       const checks=[...board.checks];checks[i]=e.target.value as Status;setBoard({...board,checks})
      }}>{statuses.map(s=><option key={s} value={s}>{label[s]}</option>)}</select></label>
     </article>)}
    </div>
   </fieldset>
   <section aria-label="Personal summary" className="border border-slate-500 rounded-xl p-4">
    <h2>Practice handover summary</h2>
    <p role="status">{count.ready} ready in this scenario · {count.followUp} follow-up · {count.notReviewed} not reviewed</p>
    {count.followUp>0&&<ul>{tasks.filter((_,i)=>board.checks[i]==="follow-up").map(t=><li key={t.id}>{t.label}</li>)}</ul>}
    <p>Summary of your fictional choices only. It does not certify a shift, staffing level or safety outcome. There is no shared manager view.</p>
    {saved&&<p>Last saved {new Date(saved.savedAt).toLocaleString()} · Expires {new Date(saved.expiresAt).toLocaleDateString()} {dirty?"· Unsaved changes":""}</p>}
    <div className="bar">
     <button type="button" className="primary" disabled={!accepted||busy} onClick={()=>void save()}>Save fictional rehearsal</button>
     <button type="button" disabled={busy||!saved} onClick={()=>void clear()}>Clear saved rehearsal</button>
     <button type="button" onClick={()=>setBoard(saved?{accepted:true,shift:saved.shift,checks:[...saved.checks]}:blank())} disabled={busy||!dirty}>Discard unsaved changes</button>
    </div>
   </section>
  </>}
 </section>
}
