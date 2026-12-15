"use client"
import Costs from "./Costs"
import {useEffect,useState} from "react"
import {useSession} from "next-auth/react"
import {describe,type Schedule} from "./plan"
import {pounds} from "../lib/planning"
type Job={id:string;expires:string;area:string;mine:boolean;plan:Schedule;offers:{agency:string;total:number|null}[]}
type Inbox={enabled:boolean;agency?:string;requests:Job[];agencies:{id:string;name:string;areas:string[]}[]}
export default function Agency({plan,id}:{plan?:Schedule;id:string}){
 const {status,data}=useSession()
 if(status!=="authenticated")return null
 return <Exchange key={(data.user as {id?:string})?.id} plan={plan} id={id}/>
}
function Exchange({plan,id}:{plan?:Schedule;id:string}){
 const [box,set]=useState<Inbox>(),[area,locate]=useState(""),[chosen,pick]=useState<string[]>([])
 const [busy,lock]=useState(false),[error,say]=useState(""),[ok,agree]=useState(false)
 useEffect(()=>{pick([]);agree(false)},[id,area])
 async function sync(command?:object){
  lock(true);say("")
  try{
   if(command){
    const res=await fetch("/api/v1/care",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(command)})
    if(!res.ok)throw Error()
   }
   const response=await fetch("/api/v1/care",{cache:"no-store"})
   if(!response.ok)throw Error()
   set(await response.json())
   if(command){agree(false);pick([])}
  }catch{say("Could not confirm the change. Refresh requests before retrying.")}
  finally{lock(false)}
 }
 useEffect(()=>{void sync()},[])
 if(!box?.enabled)return error?<button onClick={()=>void sync()}>Retry agency inbox</button>:null
 return <article>
  <h2>Agency sandbox · fictional requests only</h2>
  <p>Only selected test agencies see the timetable, postcode area and needs. No family details or journal entries. Requests expire after 30 days. Withdrawal removes the request and its replies.</p>
  {plan&&!box.requests.some(r=>r.id===id)&&<>
   <label>Sample postcode area<select value={area} onChange={e=>locate(e.target.value)}><option value="">Choose…</option>
   {[...new Set(box.agencies.flatMap(a=>a.areas))].map(a=><option key={a}>{a}</option>)}</select></label>
   {box.agencies.filter(a=>a.areas.includes(area)).map(a=><label key={a.id}><input type="checkbox" checked={chosen.includes(a.id)} onChange={e=>{agree(false);pick(e.target.checked?[...chosen,a.id]:chosen.filter(x=>x!==a.id))}}/>{a.name}</label>)}
   <label><input type="checkbox" checked={ok} onChange={e=>agree(e.target.checked)}/>I have permission to share this fictional request with the selected test agencies.</label>
   {chosen.length>5&&<p role="alert">Choose up to five agencies.</p>}
   <button disabled={busy||!ok||!chosen.length||chosen.length>5} onClick={()=>void sync({action:"request",area,id,consent:ok,plan,agencies:chosen})}>Request test quotes</button>
  </>}
  <button disabled={busy} onClick={()=>void sync()}>Refresh requests</button>
  <p role="status">{error}</p>
  {box.requests.map(r=><article key={r.id}>
   <h3>{r.mine?"My request":box.agency+" · Quote request"} · {r.area}</h3>
   <p>{describe(r.plan).join(" · ")}</p>
   <p>Expires <time dateTime={r.expires}>{new Date(r.expires).toLocaleString()}</time></p>
   {r.mine?<Costs plan={r.plan} offers={r.offers}/>:r.offers.map(o=><p key={o.agency}>{o.agency} · {o.total===null?"Awaiting quote":"£"+(o.total/100).toFixed(2)+" total"}</p>)}
   {r.mine?<button disabled={busy} onClick={()=>{if(confirm("Withdraw this request and delete its quotes?"))void sync({action:"withdraw",id:r.id})}}>Withdraw request</button>:
    <form onSubmit={e=>{
     e.preventDefault()
     const total=pounds(String(new FormData(e.currentTarget).get("fee")))
     if(!total||total>100000000){say("Enter a positive total up to £1,000,000.");return}
     void sync({action:"quote",id:r.id,total,available:true})
    }}>
     <label>Whole period including fees (£)<input name="fee" required inputMode="decimal"/></label>
     <label><input required type="checkbox"/>We can cover this schedule.</label>
     <button disabled={busy}>Submit test quote</button>
    </form>}
  </article>)}
 </article>
}
