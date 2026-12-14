"use client"
import {useSession} from "next-auth/react"
import {useEffect,useRef,useState} from "react"
import {MessagesSquare,X} from "lucide-react"
import {groups} from "../Directory"
import {answer,supportDraft,suggestions,sensitive,type Answer} from "./answers"
import "./support.css"

const menu:readonly (readonly [string,string])[]=groups.flatMap(group=>Array.from(group[2] as readonly (readonly [string,string])[]))
type Ticket={id:string,closed:boolean,messages:{text:string,time:number,staff:boolean}[]}
type Desk={more?:boolean,tickets:Ticket[],ready:boolean,staff:boolean,ref:string,signedIn:boolean}
export default function Support(){
 const {data,status}=useSession()
 const [opened,toggle]=useState(false)
 const [request,context]=useState("")
 useEffect(()=>{
  function showRequest(e:Event){
   const ref=(e as CustomEvent).detail
   if(typeof ref!=="string"||!/^[a-f0-9]{8}$/.test(ref))return
   if(opened&&!window.confirm("Open help for this request? Any unsent draft will be lost."))return
   context(ref);toggle(true)
  }
  window.addEventListener("kinseso:request-help",showRequest)
  return ()=>window.removeEventListener("kinseso:request-help",showRequest)
 },[opened])
 const launcher=useRef<HTMLButtonElement>(null)
 function close(){context("");toggle(false);launcher.current?.focus()}
 return <div className="kv-help">
 <button ref={launcher} className="kh-launch" aria-expanded={opened} aria-label="Customer support" onClick={()=>opened?close():toggle(true)}><MessagesSquare size={21}/><span>Help</span></button>
 {opened&&<Panel request={request} key={request+((data?.user as {id?:string})?.id||status)} close={close}/>}
 </div>
}
function Panel({close,request}:{close:()=>void;request:string}){
 const [offset,page]=useState(0)
 const [history,append]=useState<(Answer&{question:string})[]>([]),[draft,edit]=useState(request?"Shopping Call request "+request+" — I need help with ":"")
 const [desk,load]=useState<Desk>(),[human,transfer]=useState(!!request),[selected,select]=useState("")
 const [busy,lock]=useState(false),[note,say]=useState(""),[resolve,finish]=useState(false)
 const nonce=useRef(""),pending=useRef(false),seq=useRef(0)
 const log=useRef<HTMLDivElement>(null)
 const ticket=desk?.staff?desk.tickets.find(t=>t.id===selected):desk?.tickets[0]
 async function sync(send=false){
  if(pending.current)return
  if(send){pending.current=true;lock(true);say("");nonce.current||=crypto.randomUUID()}
  const n=++seq.current
  try{
   const r=await fetch("/api/v1/support?offset="+offset,{cache:"no-store",signal:AbortSignal.timeout(9000),...(send?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:draft,id:selected,nonce:nonce.current,close:resolve,lastTime:desk?.staff?ticket?.messages.at(-1)?.time:undefined})}:{})})
   const result=await r.json()
   if(n!==seq.current)return
   if(!r.ok){if(r.status===403||r.status===401)load(undefined);say(result.error||"Inbox unavailable.");return}
   if(result.staff&&!desk?.staff&&request)edit("")
   load(result)
   if(send){edit("");nonce.current="";finish(false);say(result.staff?"Reply saved.":result.ready?"Sent to the support inbox.":"Saved. No staff account is connected yet.")}
  }catch{if(n===seq.current)say("Connection interrupted. Recheck the inbox before retrying.")}
  finally{if(send){pending.current=false;lock(false)}}
 }
 useEffect(()=>{void sync();return ()=>{seq.current++}},[offset])
 useEffect(()=>{
  if(!human&&!desk?.staff)return
  const timer=setInterval(()=>{if(!document.hidden)void sync()},10000)
  return ()=>clearInterval(timer)
 },[human,desk?.staff,offset])
 useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight},[history.length,human,ticket?.messages.at(-1)?.time,selected])
 function ask(q:string){
  if(!q.trim())return
  if(sensitive(q)){say("Remove email addresses, passwords, card details and codes first.");return}
  say("")
  const a=answer(q,history.at(-1),menu)
  append(items=>[...items.slice(-19),{...a,question:q}])
  if(a.handoff){nonce.current="";transfer(true);edit(supportDraft(q,history.at(-1),menu));say(a.text);void sync()}else edit("")
 }
 const inbox=human||desk?.staff
 const last=history.at(-1)
 function startHandoff(){
  nonce.current=""
  transfer(true)
  if(!draft.trim()&&last&&!last.handoff)edit(supportDraft(last.question,last,menu))
  say("Review your message before sending. Earlier chat stays private.")
  void sync()
 }
 return <section className="kh-panel" role="dialog" aria-label="Kinseso support" onKeyDown={e=>{if(e.key==="Escape"&&!busy)close()}}>
 <header><strong>{desk?.staff?"Staff inbox":human?"Human support":"Kinseso assistant"}</strong><button autoFocus disabled={busy} aria-label="Close support" onClick={close}><X size={19}/></button></header>
 {!desk?.staff&&<div className="kh-tools"><button disabled={busy} aria-pressed={!human} onClick={()=>{transfer(false);say("");edit("");nonce.current=""}}>Assistant</button>
 <button disabled={busy} aria-pressed={human} onClick={startHandoff}>Talk to a person {desk?.tickets.length?"· Inbox":""}</button></div>}
 {desk?.staff&&(offset>0||desk.more)&&<div className="kh-tools">{[[-20,"Previous"],[20,"Next"]].map(([n,label])=><button key={label} disabled={busy||(n===-20?!offset:!desk.more)} onClick={()=>{page(offset+Number(n));select("");edit("");say("");finish(false)}}>{label}</button>)}</div>}
 {desk?.staff&&<select aria-label="Choose a conversation" disabled={busy} value={selected} onChange={e=>{select(e.target.value);edit("");finish(false);say("");nonce.current=""}}><option value="">Choose a conversation ({desk.tickets.length})</option>{desk.tickets.map(t=><option key={t.id} value={t.id}>{t.closed?"Closed":t.messages.at(-1)?.staff?"Replied":"Waiting"} · {t.id.slice(0,8)} · {t.messages.at(-1)?.text.slice(0,35)}</option>)}</select>}
 <div className="kh-log" ref={log} role="log" aria-live="polite">
 {!inbox?<><p>I’m the Kinseso automated guide. Ask a question or type “Open” followed by a menu name.</p>
 {history.map((a,i)=><div key={i}><p className="kh-mine">{a.question}</p><p>{a.text} {a.url&&<a href={a.url}>{a.label||menu.find(([,url])=>url===a.url)?.[0]||"Open page"} ↗</a>}</p></div>)}</>:<>
 {!desk?.staff&&<p>{!desk?"Checking inbox…":!desk.ready?"Staff access is pending. Requests can be saved, but nobody can reply yet.":"Leave a message for the team. Replies appear here. No immediate response is guaranteed."} Review the message before sending. Leave out addresses and handover codes.</p>}
 {ticket&&<><small>Request {ticket.id.slice(0,8)} · {ticket.closed?"Resolved":ticket.messages.at(-1)?.staff?"Staff replied":"Waiting for staff"}</small>
 {ticket.messages.map((m,i)=><p key={i} className={m.staff===desk?.staff?"kh-mine":""}><small>{m.staff?"Support team":"Customer"} · {new Date(m.time).toLocaleString()}</small>{m.text}</p>)}</>}
 </>}
 </div>
 {inbox&&desk&&!desk.signedIn&&<small>Guest replies use a 30-day cookie. Return signed out on this browser or sign in before sending.</small>}
 {inbox&&desk?.ref&&<details><summary>Account support reference</summary><code>{desk.ref}</code></details>}
 {!inbox&&<div className="kh-tools kh-suggestions">
 {(history.length?suggestions(last?.url):["Create account","Shopping Call","Payments","Recording"]).map(t=><button key={t} onClick={()=>ask(t)}>{t}</button>)}
 {last&&<><button onClick={startHandoff}>Still need help</button><button onClick={()=>{append([]);edit("");say("");nonce.current=""}}>Clear chat</button></>}
 </div>}
 <small>Beta · Use sample details only. No passwords, codes or card numbers.</small>
 {note&&<div role="status">{note}</div>}
 {desk?.staff&&ticket&&<label><input type="checkbox" checked={resolve} onChange={e=>finish(e.target.checked)}/> Resolve after reply</label>}
 <form onSubmit={e=>{e.preventDefault();if(sensitive(draft)){say("Remove private details and codes before sending.");return}if(inbox)void sync(true);else ask(draft)}}>
 <textarea onKeyDown={e=>{if(!inbox&&e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();ask(draft)}}} rows={2} maxLength={800} aria-label="Support message" placeholder={inbox?"Describe the issue…":"Ask a question…"} disabled={busy} value={draft} onChange={e=>{nonce.current="";edit(e.target.value)}}/>
 <button disabled={busy||!draft.trim()||!!inbox&&(!desk||desk.staff&&!ticket)}>{busy?"Saving…":!inbox?"Ask":desk?.staff?"Reply":"Send"}</button>
 </form>
 {inbox&&<button disabled={busy} onClick={()=>{say("");void sync()}}>Refresh inbox</button>}
 </section>
}
