"use client"
import {useSession} from "next-auth/react"
import {useRef,useState,useEffect} from "react"
import KseeWorkspace from "./KseeWorkspace"
import {assistantIntent,type AssistantTask,type AssistantSnapshot} from "../../trust/lib/assistant"

const path="/api/v1/assistant"
const mb=(bytes:number)=>new Intl.NumberFormat(undefined,{maximumFractionDigits:2}).format(bytes/1000000)+" MB"

export default function KseeTasks(){
 const {data}=useSession()
 const user=data?.user as {id?:string;staffVerified?:boolean;adminVerified?:boolean}|undefined
 return <KseeMemberTasks key={user?.id&&!user.staffVerified&&!user.adminVerified?user.id:"guest"} />
}
function KseeMemberTasks(){
 const {data,status}=useSession()
 const user=data?.user as {id?:string;staffVerified?:boolean;adminVerified?:boolean}|undefined
 const [workspace,openWorkspace]=useState(false)
 const [modelEnabled,enableModel]=useState(false)
 const [snapshot,show]=useState<AssistantSnapshot>(),[draft,edit]=useState(""),[note,say]=useState(""),[busy,lock]=useState(false)
 const inFlight=useRef(false),nonce=useRef<{title:string,token:string}|undefined>(undefined)
 async function request(suffix="",body?:object){
  const res=await fetch(path+suffix,{credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(20000),
   ...(body!==undefined?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})})
  if(!res.ok){
   if(res.status===401||res.status===403)throw Error("Sign in to your personal account and reopen KSEE.")
   if(res.status===429)throw Error("Please wait before checking or creating more tasks.")
   if(res.status===409)throw Error("The task changed or expired. Refresh the task list.")
   throw Error("KSEE is unavailable. No outcome was confirmed.")
  }
  const response=await res.json()
  return response.data
 }
 function merge(task:AssistantTask){
  show(old=>old?{...old,tasks:[task,...old.tasks.filter(t=>t.id!==task.id)].slice(0,10)}:old)
 }
 async function check(){
  const result=await request() as AssistantSnapshot
  show(result)
 }
 async function run(work:()=>Promise<void>){
  if(inFlight.current||!user?.id||user.staffVerified||user.adminVerified)return
  inFlight.current=true;lock(true);say("")
  try{await work()}catch(error){
   say(error instanceof Error&&error.name!=="TimeoutError"?error.message:"Connection interrupted. Refresh before retrying.")
  }finally{lock(false);inFlight.current=false}
 }
 useEffect(()=>{
  if(!user?.id||user.staffVerified||user.adminVerified)return
  void run(check)
  let cancelled=false
  request("/interpret").then(value=>{if(!cancelled)enableModel(value?.enabled===true)}).catch(()=>{})
  return ()=>{cancelled=true}
 },[user?.id,user?.staffVerified,user?.adminVerified])
 function ask(){
  const intent=assistantIntent(draft)
  if(!intent){say("Try “Check my TrustCloud” or “Create incident: [brief title]”. No private identifiers or codes.");return}
  if(intent.tool==="check"){void run(check);edit("");return}
  void run(async()=>{
   if(!snapshot)await check()
   // Keep the same token if the network outcome is uncertain.
   const plan=nonce.current?.title===intent.title?nonce.current:{title:intent.title,token:crypto.randomUUID()}
   nonce.current=plan
   const task=await request("/plan",{tool:"incident-create",title:intent.title,token:plan.token}) as AssistantTask
   merge(task);edit("");nonce.current=undefined;say("Plan saved. Review it before confirming.")
  })
 }
 function interpretRequest(){
  if(!modelEnabled||!draft.trim())return
  if(!window.confirm("Send only this generic request to Vercel Token Pass (GLM Flash) to suggest a supported KSEE command? Do not include names, details, identifiers or evidence. Nothing executes automatically.\n\n"+draft.trim()))return
  void run(async()=>{
   const proposal=await request("/interpret",{text:draft.trim(),consent:true}) as {command?:unknown;source?:string}
   if(typeof proposal.command==="string"&&assistantIntent(proposal.command)){
    edit(proposal.command);say("Suggested command. Review the text and select Ask KSEE to proceed. Nothing has been performed.")
   }else say(proposal.source==="limit"?"Today's optional AI allowance has been used. You can still use local commands.":"No supported command suggested, or AI is unavailable. Use local commands or ask human support.")
  })
 }
 function decide(task:AssistantTask,action:"confirm"|"cancel"){
  void run(async()=>{
   const receipt=await request("/"+encodeURIComponent(task.id)+"/"+action,{}) as AssistantTask
   merge(receipt)
   say(receipt.status==="completed"?"Incident created for review. No evidence was attached and no decision was recorded.":"Task cancelled.")
   try{await check()}catch{say(receipt.status==="completed"?"Incident created. Refresh to update account totals.":"Task cancelled. Refresh to update the list.")}
  })
 }
 if(status==="loading")return <p role="status">Checking your account…</p>
 if(!user?.id||user.staffVerified||user.adminVerified)return <div className="kh-log"><p>KSEE tasks work only in your signed-in personal member area. <a href="/login">Sign in</a> or switch to Member from your account menu.</p></div>
 return <>
  <div className="kh-tools"><button type="button" aria-pressed={!workspace} onClick={()=>openWorkspace(false)}>TrustCloud tasks</button><button type="button" aria-pressed={workspace} onClick={()=>openWorkspace(true)}>Private workspace</button></div>
  {workspace?<KseeWorkspace/>:<>
  <div className="kh-log" aria-live="polite" aria-label="KSEE task status">
   <p>KSEE can check your TrustCloud and prepare an incident review. It reads your account only. It asks before creating a case. It does not trade, purchase, publish, share evidence or send messages.</p>
   {snapshot&&<>
    <p><strong>TrustCloud status</strong>{"\n"}{snapshot.cameras} registered cameras · {snapshot.verified} unexpired verified recordings{"\n"}{mb(snapshot.usage)} of {mb(snapshot.workspaceBytes)} reserved{"\n"}{snapshot.review} incidents awaiting review{"\n"}Checked {new Date(snapshot.checked).toLocaleString()} <a href="/trust/app/dashboard">Open dashboard ↗</a></p>
    {snapshot.tasks.length===0&&<p>No recent KSEE tasks.</p>}
    {snapshot.tasks.map(task=><div className="kh-task" key={task.id}>
      <p><strong>{task.title}</strong>{"\n"}{task.status==="pending"?"Awaiting your approval · expires "+new Date(task.expires).toLocaleTimeString():task.status==="completed"?"Completed · incident created for review":task.status==="cancelled"?"Cancelled":"Expired"}
      {task.incidentId&&<a href="/trust/app/incidents">Review saved incidents ↗</a>}</p>
      {task.status==="pending"&&<><small>This creates one private, unconfirmed case with your title and no recording attached.</small><div className="kh-tools"><button disabled={busy} onClick={()=>decide(task,"confirm")}>Confirm: create case</button><button disabled={busy} onClick={()=>decide(task,"cancel")}>Cancel plan</button></div></>}
    </div>)}
   </>}
  </div>
  <div className="kh-tools"><button disabled={busy} onClick={()=>void run(check)}>Check my TrustCloud</button><button disabled={busy} onClick={()=>edit("Create incident: ")}>Prepare incident</button></div>
  <small>Tasks are private account records. Local commands do not use an external model. Optional AI interpretation uses only short generic non-sensitive wording through Vercel Token Pass. Use local commands for private titles. Suggestions never execute automatically.</small>
  {modelEnabled&&<div className="kh-tools"><button type="button" disabled={busy||!draft.trim()} onClick={interpretRequest}>Interpret with AI</button></div>}
  {note&&<div role="status">{note}</div>}
  <form onSubmit={e=>{e.preventDefault();ask()}}>
   <textarea rows={2} value={draft} maxLength={160} disabled={busy} aria-label="KSEE task request" placeholder="Check my TrustCloud" onChange={e=>edit(e.target.value)}/>
   <button disabled={busy||!draft.trim()}>{busy?"Working…":"Ask KSEE"}</button>
  </form>
  </>}
 </>
}
