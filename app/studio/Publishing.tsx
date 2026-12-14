"use client"
import {useCallback,useEffect,useState} from "react"
type Scheduled={id:string,caption:string,due:number,checked:number}
async function api(path:string,method="GET",body?:object){
 const r=await fetch("/api/v1/creators/schedule"+path,{method,body:body?JSON.stringify(body):undefined,headers:{"Content-Type":"application/json"},cache:"no-store"})
 const result=await r.json()
 if(!r.ok)throw Error(result.message||"Check your creator profile.")
 return result.data
}
export default function Publishing({post,enabled}:{post:string,enabled:boolean}){
 const [queue,set]=useState<Scheduled[]>([]),[when,choose]=useState(""),[message,say]=useState("")
 const [busy,lock]=useState(false),[stats,show]=useState<{posts:number,likes:number}>()
 const refresh=useCallback(async()=>{
  const data=await api("")
  if(!data.profile){say("Join Social Hub to publish original content.");return}
  set(data.queue.map((q:Scheduled)=>({...q,checked:Date.now()})));show(data.stats)
 },[])
 useEffect(()=>{const timer=setTimeout(()=>void refresh().catch(()=>say("Publishing unavailable.")),0);return ()=>clearTimeout(timer)},[refresh])
 const next=queue.find(q=>q.due>=q.checked-300000)
 useEffect(()=>{
  if(!next)return
  const timer=setTimeout(async()=>{
   try{await api("/"+next.id,"POST",{dispatch:true});say("Published on Social Hub.");await refresh()}
   catch(e){say((e as Error).message+" Check your queue before retrying.")}
  },Math.max(500,next.due-Date.now()+300))
  return ()=>clearTimeout(timer)
 },[next,refresh])
 async function schedule(){
  const due=when?new Date(when).getTime():0
  if(when&&(!Number.isFinite(due)||due<=Date.now())){say("Select a future time.");return}
  if(!confirm("I own this original text, have permission to publish it, and approve this public Social Hub post "+(due?"for "+new Date(due).toLocaleString():"now")+".\n\nAI-assisted · "+post))return
  lock(true)
  try{await api("","POST",{caption:post,original:true,approved:true,due});say("Approved for Social Hub.");choose("");await refresh()}
  catch(e){say((e as Error).message)}finally{lock(false)}
 }
 return <section>
  <h2>Social Hub · public text</h2>
  <p>Only the approved caption is shared. Scheduled text is frozen at approval. Keep Studio open and signed in at delivery time. After five minutes late, posts expire.</p>
  {stats&&<><p>Your profile · {stats.posts} posts · {stats.likes} likes</p>
   <label>Local posting time · blank for now<input type="datetime-local" value={when} onChange={e=>choose(e.target.value)}/></label>
   <button disabled={!enabled||busy||!post.trim()} onClick={schedule}>{when?"Schedule approved text":"Publish approved text"}</button>
  </>}
  <output>{message}</output>
  {queue.map(q=><div key={q.id}><p>{new Date(q.due).toLocaleString()} · {q.caption}</p>
   <button onClick={async()=>{try{await api("/"+q.id,"DELETE");await refresh()}catch{say("Check post status.")}}}>Cancel scheduled post</button></div>)}
 </section>
}
