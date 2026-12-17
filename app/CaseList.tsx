"use client"
import {useSession} from "next-auth/react"
import {useEffect,useState} from "react"
type Case={id:string,title:string,created:number,capture?:number,status:string,reviewer?:string,severity?:string,model?:string,score?:number,clip?:string,context?:{id:string}[],moments?:{note:string}[],notes?:string}
export default function CaseList({motion=false}:{motion?:boolean}){
  const {status,data}=useSession()
 return <main className="suite"><small>TRUSTCLOUD · PRIVATE WORKSPACE</small>
 <h1>{motion?"Motion review":"Incident reports"}</h1>
 <p>{motion?"Review changes between sampled frames. A high percentage can come from lighting or camera movement. Inspect the clip before recording a decision. This tool cannot determine fault or detect a collision.":"Search your saved cases and print the filtered list. Use Incidents to review a clip, edit notes or export an individual case."}</p>
 <div className="bar"><a href="/trust/app/incidents">Open Incidents</a><a href={motion?"/report":"/ai"}>{motion?"All reports":"Motion review"}</a><a href="/trust/app/evidence">Evidence Vault</a></div>
 {status==="loading"?<output>Checking account…</output>:status==="authenticated"?<MemberView key={data.user?.email||"member"} motion={motion}/>:<a href="/login">Sign in to load your cases</a>}
</main>
}
function MemberView({motion=false}:{motion?:boolean}){
 const [cases,set]=useState<Case[]>([]),[state,show]=useState("Loading"),[retry,reload]=useState(0)
 const [q,search]=useState(""),[filter,select]=useState("All")
 useEffect(()=>{
  const c=new AbortController()
  show("Loading")
  fetch("/api/v1/incidents",{signal:c.signal,cache:"no-store"}).then(async r=>{
   if(!r.ok){show(r.status===401?"Sign in":"Failed");return}
   const {data}=await r.json()
   if(!Array.isArray(data))throw Error()
   if(!c.signal.aborted){set(data);show("Ready")}
  }).catch(()=>{if(!c.signal.aborted)show("Failed")})
  return ()=>c.abort()
 },[retry])
 const rows=cases.filter(x=>(!motion||x.model)&&(filter==="All"||filter===x.status)&&[x.title,x.id,x.clip,...(x.context||[]).map(c=>c.id),...(x.moments||[]).map(m=>m.note),x.notes,x.reviewer||"Account owner",x.severity||"Medium"].join(" ").toLowerCase().includes(q.toLowerCase().trim())).sort((a,b)=>(b.capture||b.created)-(a.capture||a.created))
 return <>
 {state==="Sign in"?<a href="/login">Sign in to load your cases</a>:state==="Ready"?<>
 <div className="bar"><input type="search" aria-label="Search case title, notes or ID" placeholder="Title, notes, reviewer or ID" value={q} onChange={e=>search(e.target.value)}/>
 <select aria-label="Review status" value={filter} onChange={e=>select(e.target.value)}>{["All","Review","Confirmed","Rejected"].map(x=><option key={x}>{x}</option>)}</select>
 <button onClick={()=>reload(retry+1)}>Refresh</button><button disabled={!rows.length} onClick={()=>window.print()}>Print or save PDF</button></div>
 <output>{rows.length} matching cases · {filter}</output>
 {!rows.length&&<p>{cases.length?"Try clearing your search or changing the status.":"No cases yet. Open Incidents to create a test case."}</p>}
 {rows.map(x=><article key={x.id}><small>{new Date(x.capture||x.created).toLocaleString("en-GB")} · {x.status} · {x.severity||"Medium"} priority · {x.reviewer||"Account owner"}</small>
 <h2>{x.title}</h2><p>Case {x.id} · Main clip {x.clip||"unlinked"}{x.context?.length?" · "+(x.context.length+1)+" clips in timeline":""}</p>
 {x.model&&typeof x.score==="number"&&<><label>Sampled pixels changed · {Math.round(x.score*100)}%<meter min={0} max={1} value={x.score}/></label><p>{x.model}</p></>}
 <p>{x.notes||"No saved notes"}</p><a href={"/trust/app/incidents#case-"+encodeURIComponent(x.id)}>Review this case</a></article>)}</>:<output>{state==="Failed"?<>Cases unavailable. <button onClick={()=>reload(retry+1)}>Retry</button></>:"Checking your account…"}</output>}
 </>
}
