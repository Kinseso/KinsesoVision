"use client"
import {useSession} from "next-auth/react"
import {useEffect,useState,useRef,type FormEvent} from "react"
import type {Snapshot} from "./engine"
import {cities,goals,identities,interests,lines,preferences} from "./options"
import "../dating/dating.css"

type Card=Snapshot["events"][number]["host"]
function summary(c:Card){
 return <><strong>{c.alias} · {c.age}</strong> · {c.identity} · {c.city} · {c.goal} · {c.interest}</>
}
const date=(n:number)=>new Date(n).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})
function field(name:string,title:string,options:readonly string[]){
 return <label>{title}<select name={name} required><option value="">Choose…</option>{options.map(x=><option key={x}>{x}</option>)}</select></label>
}
function Introductions(){
 const [v,set]=useState<Snapshot>(),[note,say]=useState("Loading…"),[busy,lock]=useState(false)
 const waiting=useRef(false)
 async function send(op:string,args:Record<string,unknown>={},quiet=false){
  if(waiting.current)return
  waiting.current=true
  if(!quiet)lock(true)
  try{
   const response=await fetch("/api/v1/matchmaking",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({op,...args}),signal:AbortSignal.timeout(12000)})
   if(!response.ok){
    if(response.status===401||response.status===403)set(undefined)
    say(response.status===409?"Action unavailable. Check the time, attendance and limits, then refresh.":response.status===400?"Check the request details and age range.":"Could not access introductions. Refresh or sign in again.")
    return
   }
   set(await response.json())
   if(!quiet)say(op==="read"?"Up to date.":"Saved.")
  }catch{say("Connection interrupted. Refresh to check your request.")}
  finally{waiting.current=false;lock(false)}
 }
 useEffect(()=>{void send("read")},[])
 const live=v?.events.some(e=>e.session?.phase==="Open"||e.session?.phase==="Scheduled")
 useEffect(()=>{
  if(!live)return
  const t=setInterval(()=>{if(!document.hidden)void send("read",{},true)},12000)
  return ()=>clearInterval(t)
 },[live])
 function action(text:string,op:string,args:Record<string,unknown>={},prompt?:string){
  return <button type="button" disabled={busy} onClick={()=>{if(!prompt||window.confirm(prompt))void send(op,args)}}>{text}</button>
 }
 function request(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  const d=Object.fromEntries(new FormData(e.currentTarget))
  void send("request",{profile:{...d,age:Number(d.age),min:Number(d.min),max:Number(d.max),adult:d.adult==="on",consent:d.consent==="on"}})
 }
 const me=v?.me
 return <>
  <div className="kd-row">{action("Refresh requests","read")}<output role="status">{note}</output></div>
  {v?.admin&&<section className="kd-panel">
   <h2>Administrator review · {v.queue.filter(p=>p.status==="Pending").length} pending</h2>
   <p>Review requests and reports. Schedule only mutually accepted introductions. Open the room at the agreed time, monitor the discussion and finish the meeting before members choose.</p>
   {!v.queue.length&&<p>No requests yet.</p>}
   {v.queue.map(p=><article key={p.id}><p>{summary(p)} · {p.status}</p>
    <p>Seeking {p.seeking}, {p.min}–{p.max} · Preferred interest: {p.desired}</p>
    {!p.self&&<div className="kd-row">
     {p.status==="Pending"&&action("Approve request","approve",{host:p.id})}
     {p.status!=="Removed"&&action("Remove request","remove",{host:p.id},"Remove this participant and cancel their sessions?")}
    </div>}</article>)}
   <details><summary>Reports and moderation history</summary>
    {v.log.map((l,i)=><p key={i}>{date(l.at)} · {l.action} · {l.actor} · {l.host} {l.target}</p>)}
   </details>
  </section>}
  {v&&!me&&!v.admin&&<form className="kd-panel" onSubmit={request}>
   <h2>Request an introduction</h2>
   <p>Use fictional details only. We assign a nickname. An administrator reviews your request. Once approved, compatible participants can see your nickname, age, city, gender, goal and interest. Your preferences stay with you and the review team.</p>
   <div className="kd-grid"><div>
    {field("identity","I am",identities)}
    <label>Sample age<input type="number" min="18" max="99" name="age" required/></label>
    {field("city","City",cities)}{field("interest","My interest",interests)}
   </div><div>
    {field("seeking","I would like to meet",preferences)}
    <div className="kd-row"><label>Minimum age<input name="min" type="number" required min="18" max="99" defaultValue="18"/></label>
     <label>Maximum age<input name="max" type="number" required min="18" max="99" defaultValue="99"/></label></div>
    {field("goal","Relationship goal",goals)}
    {field("desired","Preferred interest",[...interests,"Any"])}
   </div></div>
   <p>Requests expire after 14 days. Withdraw at any time. Moderation records can remain for up to 14 days. Only confirmed attendees and administrators can see the group discussion.</p>
   <label><input required type="checkbox" name="adult"/> I confirm I am at least 18.</label>
   <label><input required type="checkbox" name="consent"/> I agree to administrator review, compatible profile sharing and moderated online introductions.</label>
   <button disabled={busy} className="kd-hot">Submit matchmaking request</button>
  </form>}
  {me&&<article className="kd-panel"><h2>My request · {me.status}</h2><p>{summary(me)}</p>
   <p>Seeking {me.seeking}, {me.min}–{me.max} · Preferred interest: {me.desired} · Expires {date(me.expires)}</p>
   {me.status==="Approved"&&<p>Browse people with compatible age ranges, gender preferences and goals. Show interest to ask to join their introduction. Check back here for invitations.</p>}
   {action("Withdraw request","withdraw",{},"Withdraw your request and leave all meetings?")}
  </article>}
  {v?.events.map(e=>{
   const host=e.host.id,s=e.session
   const control=(text:string,op:string,target?:string,prompt?:string)=>action(text,op,{host,target},prompt)
   function schedule(ev:FormEvent<HTMLFormElement>){
    ev.preventDefault()
    const at=new Date(String(new FormData(ev.currentTarget).get("when"))).getTime()
    void send("schedule",{host,at})
   }
   return <article key={host} className="kd-panel">
    <h2>{e.mine?"My introductions":e.invited?"You’re invited":e.interested?"Interest sent":e.host.alias}</h2>
    {!e.mine&&<p>{summary(e.host)} {e.sharedWish&&"· Preferred interest"}</p>}
    {(e.mine||e.moderator)&&<>
     <p>{e.applicants.length} interested · {e.applicants.filter(a=>a.invited).length} invited · Up to eight guests per session.</p>
     {e.applicants.map(a=><div key={a.id}><p>{summary(a)} · {a.going?"Confirmed":a.invited?"Invited":"Interested"}</p>
      <div className="kd-row">
       {e.mine&&!s&&!a.invited&&control("Accept interest","invite",a.id)}
       {e.mine&&!s&&control("Pass","pass",a.id)}
       {e.mine&&control("Report and block","report",a.id,"Report this person to the administrator and block them?")}
       {e.moderator&&a.invited&&control("Exclude guest","exclude",a.id,"Exclude this guest?")}
      </div></div>)}
     {!s&&e.moderator&&e.applicants.some(a=>a.invited)&&<form onSubmit={schedule}>
      <label>Meeting time · your local time, within seven days<input name="when" type="datetime-local" required/></label>
      <button disabled={busy}>Schedule introduction</button>
     </form>}
    </>}
    {!e.mine&&!v.admin&&<div className="kd-row">
     {e.interested?control("Withdraw interest","leave"):control("Show interest","interest")}
     {control("Report and block","report",host,"Report this person to the administrator and block them?")}
    </div>}
    {s&&<>
     <h3>{s.phase} · {date(s.at)} · {Intl.DateTimeFormat().resolvedOptions().timeZone}</h3>
     <p>Online group introduction · up to one hour. Joining shares your sample profile and messages with the group. Do not exchange private details.</p>
     {e.moderator?<div className="kd-row">
      {s.phase==="Scheduled"&&(s.ready?control("Open meeting","open"):<p>Waiting for the host and at least one guest to confirm.</p>)}
      {s.phase==="Open"&&control("Finish meeting","finish")}
      {control("Cancel meeting","cancel",undefined,"Cancel this session and clear its messages?")}
     </div>:<div className="kd-row">
      {s.phase==="Scheduled"&&(s.going?<p>Attendance confirmed. Return here at the meeting time.</p>:control("Confirm attendance","rsvp"))}
      {s.phase==="Open"&&s.going&&!s.attending&&control("Join introduction","join")}
      {control(e.mine?"Cancel session":"Decline and leave","decline",undefined,"Leave this introduction?")}
     </div>}
     {(s.attending||e.moderator)&&<>
      <h3>Attendance</h3>
      {s.present.map(p=><div key={p.id}><p>{summary(p)}</p>
       {!e.moderator&&p.id!==me?.id&&p.id!==host&&!e.mine&&control("Report and block","report",p.id,"Block this guest and leave the meeting?")}
       {e.mine&&s.phase==="Finished"&&p.id!==host&&!s.choice&&control("Choose "+p.alias,"choose",p.id,"Request a private follow-up with this guest?")}
      </div>)}
      {s.chat.map((m,i)=><p key={i}><strong>{m.alias}</strong> · {m.line}</p>)}
      {s.phase==="Open"&&s.attending&&<form onSubmit={ev=>{ev.preventDefault();void send("speak",{host,line:new FormData(ev.currentTarget).get("line")})}}>
       {field("line","Conversation starter",lines)}<button disabled={busy}>Send to group</button>
      </form>}
      {s.choice&&<p>{s.confirmed?"Both of you agreed to a follow-up.":e.mine?"Waiting for your chosen guest to respond.":"The host would like to meet again."}</p>}
      {s.choice===me?.id&&!s.confirmed&&control("Accept follow-up","confirm")}
     </>}
    </>}
   </article>
  })}
 </>
}
export default function Matching(){
 const {status,data}=useSession()
 return <main className="kd kd-intro">
  <small>KINSESO · 18+ MATCHMAKING PILOT</small><h1>Meet by <em>request.</em></h1>
  <p>Ask an administrator to arrange an online introduction with one or more interested people. You decide who to invite and whether to meet again. This pilot uses fictional details and preset messages. No offline events or automatic contact sharing.</p>
  <div className="kd-row"><a href="/dating">Dating</a><a href="/trust/creators">Social Hub</a></div>
  {status==="authenticated"?<Introductions key={data.user?.email}/>:status==="loading"?<p>Checking account…</p>:<a href="/login">Sign in to request matchmaking</a>}
 </main>
}
