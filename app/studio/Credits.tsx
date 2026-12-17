"use client"
import {useEffect,useState} from "react"
const path="/api/v1/studio-credits"
type Offer={name:string,credits:number,kind:string,pence:number,index:number}
async function send(body:object){
 const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})
 const data=await r.json()
 if(!r.ok)throw Error(data.error)
 return data
}
export default function Credits(){
 const [offers,set]=useState<{packages:Offer[],revision:number}>(),[note,say]=useState(""),[busy,lock]=useState(false)
 useEffect(()=>{
  const session=new URLSearchParams(location.search).get("receipt")
  if(session)send({session}).then(()=>{history.replaceState(null,"","/studio");location.reload()}).catch(()=>say("Unable to verify test payment. Reload to retry."))
  else fetch(path).then(r=>r.json()).then(set).catch(()=>say("Packages unavailable"))
 },[])
 if(!note&&!offers?.packages?.length)return null
 return <section><h2>Test credits</h2><output>{note}</output>
 {offers?.packages?.map(p=><button key={p.index} disabled={busy} onClick={async()=>{
  if(!confirm("Open Stripe sandbox for "+p.credits+" "+p.kind+" credits? Use only a test card."))return
  lock(true)
  try{const result=await send({index:p.index,revision:offers.revision,order:crypto.randomUUID()});location.assign(result.url)}
  catch{say("Checkout failed. Check the account before retrying.");lock(false)}
 }}>{p.name} · {p.credits} {p.kind} · £{(p.pence/100).toFixed(2)}</button>)}</section>
}
