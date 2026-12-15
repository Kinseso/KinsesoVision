"use client"
import {useSession} from "next-auth/react"
import {useEffect,useState} from "react"
export default function Activity(){
  const {status,data}=useSession()
  if(status==="loading")return <main role="status">Checking account…</main>
  if(status!=="authenticated")return <main className="suite"><h1>My activity</h1>
    <a href="/login">Sign in to see your activity</a></main>
  return <MemberView key={data.user?.email||"member"} />
}
function MemberView(){
 const [attempt,retry]=useState(0)
 const links:Record<string,string>={"Published posts":"/trust/creators",Followers:"/profile","Saved posts":"/trust/creators?view=saved",Friends:"/trust/creators?view=friends","Submitted test orders":"/orders","Recorded alerts":"/trust/app/settings",Devices:"/trust/app/devices"}
 const [metrics,set]=useState<[string,number][]>([]),[note,say]=useState("Checking account…")
 useEffect(()=>{
 let active=true
 Promise.all(["creators","shop","notifications","devices"].map(async path=>{
  const r=await fetch("/api/v1/"+path,{cache:"no-store"})
  if(!r.ok)throw Error(r.status===401?"Sign in to see your activity.":"Activity unavailable. Please retry.")
  return (await r.json()).data
 })).then(([social,shop,alerts,devices])=>{
 if(!active)return
 set([["Published posts",social.stats?.published||0],["Followers",social.stats?.followers||0],["Saved posts",social.saved?.length||0],["Friends",social.friends?.filter((f:{accepted:number})=>f.accepted).length||0],["Submitted test orders",shop.orders.filter((o:{status:string})=>o.status==="Submitted").length],["Recorded alerts",alerts.length],["Devices",devices.length]])
 say("Your pilot activity. Lists include up to 100 recent records.")
 }).catch(e=>{if(active)say(e.message)})
 return ()=>{active=false}
 },[attempt])
 return <main className="suite"><h1>My activity</h1><output>{note}</output>
 {!metrics.length&&note.startsWith("Sign")&&<a href="/login">Sign in</a>}
 <button onClick={()=>{say("Checking account…");set([]);retry(attempt+1)}} disabled={note.startsWith("Checking")}>Refresh activity</button>
 <div className="cards">{metrics.map(([label,n])=><article key={label}><a href={links[label]}>{label}</a><h2>{n}</h2></article>)}</div></main>
}
