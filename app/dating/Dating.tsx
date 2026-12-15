"use client"
import {useState,useRef,useEffect} from "react"
import {useSession} from "next-auth/react"
import {Heart,X,Bookmark,ShieldCheck,MapPin,SlidersHorizontal} from "lucide-react"
import {examples,affinity,cities,initial,interests,goals,plans,type Profile,type Member,type View} from "./model"
import Calls,{type Send} from "./Calls"
import Portrait from "./Portrait"
import "./dating.css"

const sample=()=>examples.map((p,i)=>({...p,id:String(i),saved:false,matched:false,liked:false,passed:false}))
function Select({label,options,value,onChange}:{label:string,options:string[],value:string,onChange:(v:string)=>void}){
 return <label>{label}<select value={value} onChange={e=>onChange(e.target.value)}>{options.map(o=><option key={o}>{o}</option>)}</select></label>
}
function Media(){
 const [file,pick]=useState<File>()
 const [src,show]=useState("")
 useEffect(()=>{if(file){const url=URL.createObjectURL(file);show(url);return ()=>URL.revokeObjectURL(url)}show("")},[file])
 return <details><summary>Preview a photo or video introduction</summary><p>Only on this device. No upload. Use sample media.</p>
 <input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={e=>pick(e.target.files?.[0])}/>
 {src&&file&&(file.type.startsWith("video/")?<video src={src} controls playsInline/>:<img src={src} alt="Local preview"/> )}</details>
}
export default function Dating(){
 const {status}=useSession()
 const [tab,go]=useState("Discover"),[demo,setDemo]=useState<Member[]>(sample)
 const [profile,edit]=useState<Profile>(initial),[adult,confirmAge]=useState(false)
 const [room,setRoom]=useState<View|null>(null),[code,invite]=useState(""),[entry,typeCode]=useState("")
 const [goal,setGoal]=useState("Any goal"),[city,setCity]=useState("All cities"),[tag,setTag]=useState("Any interest")
 const [min,low]=useState(18),[max,high]=useState(99),[sort,order]=useState("Shared interests")
 const [selected,open]=useState(""),[note,say]=useState(""),[text,write]=useState(""),[reason,why]=useState("Harassment")
 const [idea,choose]=useState(plans[0]),[day,date]=useState(""),[boost,preview]=useState(false)
 const [busy,wait]=useState(false),lock=useRef(false),startX=useRef<number|null>(null),seq=useRef(0)
 const members=room?.members??demo
 const matches=members.filter(m=>m.matched),current=matches.find(m=>m.id===selected)
 const me=room?.me??profile
 const choices=members.filter(m=>!m.liked&&!m.passed&&(goal==="Any goal"||m.goal===goal)&&(city==="All cities"||m.city===city)&&(tag==="Any interest"||m.tags.includes(tag))&&m.age>=min&&m.age<=max)
 choices.sort((a,b)=>sort==="My city first"?Number(b.city===me.city)-Number(a.city===me.city):affinity(me,b).length-affinity(me,a).length)
 const card=choices[0]
 const switchTab=(v:string)=>{go(v);say("")}
 useEffect(()=>{if(new URLSearchParams(location.search).get("tab")==="connections")go("Connections")},[])
 useEffect(()=>{if(status==="unauthenticated"){seq.current++;setRoom(null);invite("");edit(initial);confirmAge(false);open("");write("")}},[status])
 useEffect(()=>{write("")},[selected])
 const send:Send=async action=>{
  if(lock.current)return false
  const read=action.op==="read"
  if(!read){lock.current=true;wait(true);say("")}
  const n=++seq.current
  try{
   const response=await fetch("/api/v1/dating",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code,...action}),signal:AbortSignal.timeout(10000)})
   if(n!==seq.current)return false
   if(!response.ok){
    if(response.status===404||response.status===401){setRoom(null);invite("");open("");write("")}
    say(response.status===429?"Five rooms already active. Rejoin with your invitation or wait for expiry.":response.status===404?"Room missing or expired. Check the invitation code.":response.status===401?"Sign in again.":response.status===503?"Room storage unavailable. Try again.":"Could not complete that action. Check your alias, invitation and message. No links or contact details.")
    return false
   }
   const data=await response.json()
   if(n!==seq.current)return false
   if(read&&data.view?.call?.id!==room?.call?.id&&data.view?.call?.to===data.view?.id)say("Incoming call. Check the name before accepting.")
   setRoom(data.view)
   if(action.op==="join"){invite(data.code);typeCode("");open("");go("Discover");clear();say("Private room joined. Share the invitation only with trusted adult testers.")}
   if(action.op==="leave"){invite("");open("");go("Discover");edit(initial);confirmAge(false);say("You left the room. Your profile and conversations were removed.")}
   if(action.op==="report")say("Report recorded and profile blocked. Reports are not monitored in real time.")
   if(action.op==="like")say(data.view.members.find((m:Member)=>m.id===action.target)?.matched?"It’s a match! Open Connections.":"Like sent. Chat opens after a mutual like.")
   return true
  }catch{if(seq.current===n)say("Connection interrupted. Check the room before retrying.");return false}
  finally{if(!read){lock.current=false;wait(false)}}
 }
 useEffect(()=>{
  if(!code)return
  let stopped=false,timer:number
  async function poll(){
   if(!document.hidden||room?.call)await send({op:"read"})
   if(!stopped)timer=window.setTimeout(poll,room?.call?3000:6000)
  }
  timer=window.setTimeout(poll,room?.call?3000:6000)
  return ()=>{stopped=true;clearTimeout(timer)}
 },[code,room?.call?.id])
 function clear(){setGoal("Any goal");setCity("All cities");setTag("Any interest");low(18);high(99)}
 function act(op:string,m:Member){
  if(room){void send({op,target:m.id,reason});return}
  setDemo(list=>list.flatMap(x=>x.id!==m.id?[x]:op==="block"||op==="report"?[]:[{...x,...(op==="save"?{saved:!x.saved}:op==="like"?{liked:true,matched:true}:{liked:false,matched:false,passed:true})}]))
  say(op==="like"?"Sample match! Open Connections to plan a date.":op==="report"?"Example hidden. No report sent for a fictional profile.":op==="block"?"Example blocked for this session.":op==="save"?(m.saved?"Removed from saved.":"Saved to Connections."):"Profile dismissed.")
 }
 function safety(m:Member){return <details><summary>Safety & privacy</summary>
 <p>Keep contact details private. Never send money. Meet in a busy public place and tell someone you trust. Blocking removes the conversation.</p>
 <Select label="Reason" options={["Harassment","Underage","Scam","Other"]} value={reason} onChange={why}/>
 <div className="kd-row"><button onClick={()=>act("block",m)}>Block</button><button onClick={()=>act("report",m)}>Report & block</button></div></details>}
 const planner=<div className="kd-panel"><h2>Plan a first date</h2>
 <Select label="Public meeting idea" options={plans} value={idea} onChange={choose}/>
 <label>Proposed date<input type="date" min={new Date().toISOString().slice(0,10)} value={day} onChange={e=>date(e.target.value)}/></label>
 <p>{idea} {day&&" · "+day}</p>
 {current&&room?<button disabled={!day||busy} onClick={()=>void send({op:"message",target:current.id,text:"How about "+idea.toLowerCase()+" on "+day+"?"})}>Suggest in chat</button>:<small>Private draft. Select a mutual room match to send a suggestion.</small>}</div>
 return <main className="kd">
 <header className={!room&&tab==="Discover"?"kd-cover":undefined}><div><small> KINSESO DATING　 /　 18+ BETA</small><h1>Find your <em>spark.</em></h1>
 <span><ShieldCheck size={17}/>{room?"Private test room":"Fictional profiles"}</span></div>
 {!room&&tab==="Discover"&&<figure>
  <img src="/dating-editorial.webp" width="1536" height="1024" alt="Three fictional adult women smiling in outdoor portraits" />
  <figcaption>AI-generated portraits · Fictional people</figcaption>
 </figure>}
 </header>
 <a className="kd-request" href="/matchmaking">Request matchmaking · 18+ <span aria-hidden="true">→</span></a>
 <nav>{["Discover","Connections","My profile","Date ideas","Plus"].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>switchTab(t)}>{t}{t==="Connections"&&matches.length?" · "+matches.length:""}</button>)}</nav>
 {room?<details><summary>Private invitation · room expires 24 hours after creation</summary><p>Keep this code to rejoin with the same account. Anyone signed in with this code who confirms they are an adult can join.</p><code>{code}</code><div className="kd-row"><button onClick={async()=>{try{await navigator.clipboard.writeText(code);say("Invitation copied.")}catch{say("Select and copy the code manually.")}}}>Copy invitation</button><button onClick={()=>{if(confirm("Delete your room profile and chats?"))void send({op:"leave"})}}>Leave & delete</button></div></details>:<p>Explore examples or <button className="kd-link" onClick={()=>switchTab("My profile")}>start a private test room</button> with another adult.</p>}
 <div role="status">{note}</div>
 {room?.call&&<div className="kd-panel"><h2>{room.call.video?"Video":"Voice"} call · {matches.find(m=>[room.call!.to,room.call!.from].includes(m.id))?.name}</h2></div>}
 {room&&(room.call||current&&tab==="Connections")&&<Calls key={room.id} view={room} target={room.call?(room.call.to===room.id?room.call.from:room.call.to):current!.id} send={send}/>}
 {tab==="Discover"&&<div className="kd-grid">
 <aside className="kd-panel"><h2><SlidersHorizontal size={19}/> Your filters</h2>
 <Select label="Location" options={["All cities",...cities]} value={city} onChange={setCity}/>
 <Select label="Looking for" options={["Any goal",...goals]} value={goal} onChange={setGoal}/>
 <Select label="Interest" options={["Any interest",...interests]} value={tag} onChange={setTag}/>
 <div className="kd-row"><label>Min age<input type="number" min={18} max={99} value={min||""} onChange={e=>low(+e.target.value)}/></label><label>Max age<input type="number" min={18} max={99} value={max||""} onChange={e=>high(+e.target.value)}/></label></div>
 <Select label="Show first" options={["Shared interests","My city first"]} value={sort} onChange={order}/>
 <button onClick={clear}>Clear filters</button><p>{choices.length} profiles left · City only, no GPS.</p>
 <small>Ranked by shared interests, goals and date ideas from My profile. This is a simple comparison.</small></aside>
 {card?<article key={card.id} className="kd-card">
 <div className="kd-art" onPointerDown={e=>{startX.current=e.clientX;e.currentTarget.setPointerCapture(e.pointerId)}} onPointerCancel={()=>startX.current=null} onPointerUp={e=>{if(startX.current!==null&&Math.abs(e.clientX-startX.current)>70&&!busy)act(e.clientX>startX.current?"like":"pass",card);startX.current=null}}>
 <Portrait n={card.portrait}/><Heart aria-hidden="true" className="kd-float" size={34}/><span>{room?"Room member":"Example"} · {card.goal}</span>
 <div><h2>{card.name}, {card.age}</h2><p><MapPin size={16}/>{card.city}</p></div></div>
 <section><div className="kd-row">{card.tags.map(t=><span key={t}>{t}</span>)}</div>
 <p>My ideal first date</p><h3>{card.plan}</h3>
 <p>In common · {affinity(me,card).join(" · ")||"Explore something new"}</p>
 <div className="kd-actions"><button disabled={busy} onClick={()=>act("pass",card)}><X/>Pass</button><button aria-pressed={card.saved} disabled={busy} onClick={()=>act("save",card)}><Bookmark/>{card.saved?"Saved":"Save"}</button><button className="kd-hot" disabled={busy} onClick={()=>act("like",card)}><Heart/>Like</button></div>
 {safety(card)}</section></article>:<div className="kd-panel"><h2>{room&&!members.length?"Waiting for another tester":"No more profiles here"}</h2><p>{room&&!members.length?"Copy the invitation above and share it privately.":"Change filters or revisit passed profiles."}</p><button onClick={()=>{clear();if(room)void send({op:"reset"});else setDemo(d=>d.map(m=>({...m,passed:false})))}}>Revisit passes</button></div>}
 </div>}
 {tab==="My profile"&&<div className="kd-grid"><div className="kd-panel">
 <h2>Your dating identity</h2><p>Separate from Social Hub. Use a fictional alias and sample details. No real personal information.</p>
 <label>Alias<input maxLength={20} value={profile.name} placeholder="Letters only" onChange={e=>edit({...profile,name:e.target.value})}/></label>
 <label>Example age (18–99)<input type="number" min={18} max={99} value={profile.age||""} onChange={e=>edit({...profile,age:+e.target.value})}/></label>
 <Select label="City" options={cities} value={profile.city} onChange={city=>edit({...profile,city})}/>
 <Select label="Goal" options={goals} value={profile.goal} onChange={goal=>edit({...profile,goal})}/>
 <Select label="First date" options={plans} value={profile.plan} onChange={plan=>edit({...profile,plan})}/>
 <p>Choose 1–5 interests</p><div className="kd-row">{interests.map(t=><button key={t} aria-pressed={profile.tags.includes(t)} onClick={()=>edit({...profile,tags:profile.tags.includes(t)?profile.tags.filter(x=>x!==t):[...profile.tags,t].slice(0,5)})}>{t}</button>)}</div>
 <Media/></div>
 <div className="kd-panel"><div className="kd-preview"><Portrait n={profile.portrait}/></div>
 <button onClick={()=>edit({...profile,portrait:(profile.portrait+1)%6})}>Change illustration</button>
 <h2>{profile.name||"Your alias"}, {profile.age}</h2><p>{profile.city} · {profile.goal}</p>
 <h3>Private room · up to 12 testers</h3><p>Members can see your example profile. Likes are private until mutual. Room access lasts 24 hours. Keep the code to rejoin. Reports are stored separately. Age is self-declared.</p>
 {status!=="authenticated"?<a href="/login">Sign in to test with another adult ↗</a>:<>
 {!room&&<label>Invitation code (blank creates a room)<input value={entry} onChange={e=>typeCode(e.target.value.trim())}/></label>}
 <label><input type="checkbox" checked={adult} onChange={e=>confirmAge(e.target.checked)}/> I am 18+ and agree to share this example profile with room members.</label>
 <button className="kd-hot" disabled={busy||!adult||!profile.tags.length||!/^\p{L}[\p{L} -]{1,19}$/u.test(profile.name.trim())||profile.age<18||profile.age>99} onClick={()=>void send({op:"join",code:code||entry,profile,adult})}>{room?"Update profile":entry?"Join room":"Create room"}</button></>}</div></div>}
 {tab==="Connections"&&<div className="kd-grid"><div className="kd-panel"><h2>Connections</h2>
 {!members.some(m=>m.liked||m.saved)&&<p>Like or save someone in Discover. Examples simulate a mutual like.</p>}
 {members.filter(m=>m.saved||m.liked).map(m=><div key={m.id}><div className="kd-row"><div className="kd-thumb"><Portrait n={m.portrait}/></div><strong>{m.name} · {m.matched?"Match":m.liked?"Like sent":"Saved"}</strong></div>
 <div className="kd-row">{m.matched?<button onClick={()=>open(m.id)}>Open</button>:<button onClick={()=>act(m.liked?"pass":"like",m)}>{m.liked?"Withdraw like":"Like"}</button>}
 {m.saved&&<button onClick={()=>act("save",m)}>Unsave</button>}</div>{safety(m)}</div>)}</div>
 {current?<div className="kd-panel"><h2>{current.name}</h2>
 {room?<><p>Test chat · No personal details, links or money requests. The room retains the latest 300 messages.</p>
 <div className="kd-chat">{room.chat.filter(c=>[c.from,c.to].includes(current.id)).map((c,i)=><p key={i}><strong>{c.from===room.id?"You":current.name} · </strong>{c.text}</p>)}</div>
 <form onSubmit={async e=>{e.preventDefault();if(await send({op:"message",target:current.id,text}))write("")}}><input aria-label="Message" maxLength={300} value={text} onChange={e=>write(e.target.value)}/><button disabled={busy||!text.trim()}>Send</button></form></>:<p>Fictional match. Chat and calls are available between mutual room matches.</p>}
 <button onClick={()=>act("unmatch",current)}>Unmatch</button>{safety(current)}{planner}</div>:planner}</div>}
 {tab==="Date ideas"&&planner}
 {tab==="Plus"&&<div className="kd-panel"><h2>Plus preview</h2><p>Try a highlighted example card. No payment, membership or change to other people’s results.</p><div className="kd-preview" style={boost?{boxShadow:"0 0 30px #ff87aa",border:"3px solid gold"}:{}}><Portrait n={profile.portrait}/></div><button aria-pressed={boost} onClick={()=>preview(!boost)}>{boost?"Remove highlight":"Preview highlight"}</button></div>}
 <footer>18+ testing only · Identity and age are unverified. Use fictional data. <a href="/trust/contact">Contact Kinseso ↗</a></footer>
 </main>
}
