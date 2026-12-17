"use client"
import {useEffectEvent} from "../../trust/app/event"
import StudioAdmin from "./StudioAdmin"
import Insights from "./Insights"
import Configuration from "./Configuration"
import Overview from "./Overview"
import {useEffect,useRef,useState} from "react"
type Ticket={priority?:boolean,id:string,closed:boolean,messages:{staff:boolean,text:string,time:number}[]}
type Profile={id:string,name:string,area:string,seq:number,status:string,self:boolean,updated:number|null}
type Ops={refunds:{id:string;rev:number;quoteReference:string;total:number;state:string;self:boolean}[];metrics:Record<string,number>,review:Profile[],available:number,capacity:number}
const state=(t:Ticket)=>t.closed?"Resolved":t.messages.at(-1)?.staff?"Replied":"Waiting"
const panel="rounded-2xl border border-slate-700 bg-slate-900 p-5 min-w-0"
const button="rounded-lg bg-slate-700 px-3 py-2 text-sm hover:bg-slate-600 disabled:opacity-50 cursor-pointer"
const primary="rounded-lg bg-teal-300 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50 cursor-pointer"
async function request(path:string,body?:object){
 const res=await fetch("/api/v1/"+path,{cache:"no-store",signal:AbortSignal.timeout(15000),...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})})
 const data=await res.json()
 if(!res.ok)throw Error(data.error||data.message||"Could not load this view.")
 return data
}
export default function Desk({admin}:{admin:boolean}){
 const [tickets,setTickets]=useState<Ticket[]>([]),[ops,setOps]=useState<Ops>()
 const [offset,page]=useState(0),[more,setMore]=useState(false),[busy,lock]=useState(true)
 const [selected,select]=useState(""),[draft,edit]=useState(""),[message,say]=useState("")
 const [filter,choose]=useState("All"),[query,search]=useState("")
 const nonce=useRef(""),version=useRef(0)
 const ticket=tickets.find(t=>t.id===selected)
 const matches=tickets.filter(t=>(filter==="All"||state(t)===filter)&&[t.id,...t.messages.map(m=>m.text)].join(" ").toLowerCase().includes(query.trim().toLowerCase()))
 function reset(){select("");edit("");nonce.current=""}
 async function inbox(start:number,close?:boolean){
  const n=++version.current
  lock(true);say("")
  try{
   const sending=close!==undefined
   if(sending)nonce.current||=crypto.randomUUID()
   const data=await request("support?offset="+start,sending?{text:draft,id:selected,nonce:nonce.current,close,lastTime:ticket?.messages.at(-1)?.time}:undefined)
   if(n!==version.current)return
   if(!data.staff)throw Error("Please sign in again as staff.")
   if(sending||offset!==start||!data.tickets.some((t:Ticket)=>t.id===selected))reset()
   page(start);setTickets(data.tickets);setMore(data.more)
   if(sending)say(close?"Reply sent and request resolved.":"Reply sent.")
  }catch(e){
   if(n!==version.current)return
   setTickets([]);setOps(undefined);say(e instanceof Error?e.message:"Refresh to check the inbox.")
  }finally{if(n===version.current)lock(false)}
 }
 async function operations(input?:object){
  lock(true);say("")
  try{
   const result=await request("admin/operations",input)
   setOps(result.data)
   if(input)say("action" in input?"Simulated refund recorded. No money moved.":"Courier access updated.")
  }catch(e){setOps(undefined);say(e instanceof Error?e.message:"Refresh courier access.")}
  finally{lock(false)}
 }
 const refreshInbox=useEffectEvent(()=>void inbox(0))
 useEffect(()=>{
  const sequence=version
  const initial=setTimeout(refreshInbox,0)
  return ()=>{clearTimeout(initial);sequence.current++}
 },[admin])
 useEffect(()=>{
  if(busy||selected||draft||query||offset||filter!=="All")return
  const timer=setInterval(()=>{if(!document.hidden)refreshInbox()},30000)
  return ()=>clearInterval(timer)
 },[busy,selected,draft,query,offset,filter])
 return <main className="mx-auto max-w-6xl px-4 py-8 text-slate-100 pb-32">
 <p className="text-xs uppercase tracking-widest text-teal-300">{admin?"Administrator":"Support staff"} · Kinseso Vision</p>
 {admin&&<><Overview/><Insights/><StudioAdmin/><div className="mt-4"><Configuration/></div></>}
 <div id="inbox" className="scroll-mt-40 my-5 flex items-center justify-between flex-wrap gap-3"><h1 className="text-3xl font-bold">Customer support</h1><button className={button} disabled={busy} onClick={()=>inbox(offset)}>Refresh inbox</button></div>
 <p role="status" className="mb-3 text-teal-200">{busy?"Updating…":message}</p>
 <fieldset disabled={busy} className="grid gap-4 md:grid-cols-[minmax(280px,2fr)_3fr]">
 <section className={panel}>
 <p className="text-sm text-slate-300">Page {offset/20+1} · {tickets.filter(t=>state(t)==="Waiting").length} waiting on this page</p>
 <input className="my-3 w-full rounded-lg border border-slate-600 p-3" type="search" placeholder="Search this page" aria-label="Search requests on this page" value={query} onChange={e=>search(e.target.value)}/>
 <div className="flex gap-2 flex-wrap">{["All","Waiting","Replied","Resolved"].map(f=><button className={button+" aria-pressed:ring-2 ring-teal-300"} key={f} aria-pressed={filter===f} onClick={()=>choose(f)}>{f}</button>)}</div>
 <div className="my-4 max-h-96 overflow-auto">{matches.map(t=><button key={t.id} aria-pressed={selected===t.id} className="w-full text-left p-3 border-b border-slate-700 aria-pressed:bg-slate-800" onClick={()=>{if(selected!==t.id&&(!draft||confirm("Discard this draft?"))){reset();select(t.id);say("")}}}>
 <span className="text-teal-200">{t.priority?"Priority · ":""}{state(t)}</span> · #{t.id.slice(0,8)}<span className="block truncate">{t.messages.at(-1)?.text}</span></button>)}
 {!busy&&!matches.length&&<p>No matching conversations.</p>}</div>
 <div className="flex justify-between"><button className={button} disabled={!offset||!!draft} onClick={()=>inbox(offset-20)}>Previous</button><button className={button} disabled={!more||!!draft} onClick={()=>inbox(offset+20)}>Next</button></div>
 </section>
 <section className={panel}>{ticket?<><h2 className="font-bold">Request #{ticket.id.slice(0,8)} · {state(ticket)}</h2>
 <div className="max-h-80 my-4 overflow-auto" key={ticket.id} ref={el=>{if(el)el.scrollTop=el.scrollHeight}}>{ticket.messages.map((m,i)=><div key={i} className={"mb-3 p-3 rounded-xl whitespace-pre-wrap break-words "+(m.staff?"ml-6 bg-teal-950":"mr-6 bg-slate-800")}><small className="block text-slate-300">{m.staff?"Support":"Customer"} · {new Date(m.time).toLocaleString("en-GB")}</small>{m.text}</div>)}</div>
 <textarea className="w-full border border-slate-600 p-3 rounded-lg" rows={4} aria-label="Staff reply" placeholder="Reply without including personal details or codes" value={draft} maxLength={800} onChange={e=>{edit(e.target.value);nonce.current=""}}/>
 <div className="flex flex-wrap gap-3 mt-3"><button className={primary} disabled={!draft.trim()} onClick={()=>inbox(offset,false)}>{ticket.closed?"Reply and reopen":"Send reply"}</button><button className={button} disabled={!draft.trim()} onClick={()=>inbox(offset,true)}>Reply and resolve</button></div></>:<p>Select a conversation to read and reply. New requests appear automatically while the inbox is idle.</p>}</section>
 </fieldset>
 {admin&&<section id="cloud" className={panel+" mt-5 scroll-mt-40"}>
 <div className="flex flex-wrap justify-between gap-3"><h2 className="text-xl font-bold">TrustCloud and couriers</h2><button className={button} disabled={busy} onClick={()=>operations()}>{ops?"Refresh operations":"Load operations"}</button></div>
 {ops&&<><div className="flex flex-wrap gap-4 my-3 text-teal-200">{Object.entries(ops.metrics||{}).map(([label,value])=><span key={label}>{label} · {value}</span>)}</div>
 {ops.available<ops.capacity*.2&&<p role="alert" className="text-amber-200">Storage is below 20% free. Review capacity before recording more clips.</p>}<p className="mt-5">Shared recording storage · {(ops.available/1e6).toFixed(1)} MB free of {ops.capacity/1e6} MB</p>
 <progress aria-label="Storage used" className="w-full accent-teal-300" value={ops.capacity-ops.available} max={ops.capacity}/>
 <p className="my-4 text-sm text-slate-300">Check identity and district before approval. Approval opens the local test board. Suspension blocks new jobs and leaves current assignments in place.</p>
 <h3 className="mt-4 font-bold">Express refund reviews · test only</h3>
 <p>No provider refund is sent. A separate administrator can record a simulated full refund after cancellation or return.</p>
 {!ops.refunds?.length&&<p>No pending reviews.</p>}
 {ops.refunds?.map(r=><div key={r.id} className="flex flex-wrap items-center gap-3 my-3">
  <span>{r.quoteReference} · {r.state} · £{(r.total/100).toFixed(2)}</span>
  <button className={button} disabled={busy||r.self} onClick={()=>{if(confirm("Record this simulated full refund?"))void operations({action:"refundReview",id:r.id,rev:r.rev,total:r.total})}}>Record test refund</button>
 </div>)}
 <h3 className="mt-4 font-bold">Courier access</h3>
 {!ops.review.length&&<p>No courier profiles yet.</p>}
 {ops.review.map(p=><div key={p.id} className="flex items-center justify-between flex-wrap gap-3 py-3 border-t border-slate-700">
 <div><strong>{p.name} · {p.area}</strong> · {p.status}<small className="block break-all">{p.id} {p.updated&&" · "+new Date(p.updated).toLocaleString("en-GB")}</small></div>
 <div className="flex gap-2">{[true,false].map(approve=>{const title=approve?"Approve":"Suspend"
 return <button key={title} className={approve?primary:button} disabled={busy||p.self||p.status===(approve?"Approved":"Suspended")} onClick={()=>{if(confirm(title+" "+p.name+" in "+p.area+"?"))void operations({...p,approve})}}>{title}</button>})}</div></div>)}</>}
 </section>}
 </main>
}
