"use client"
import {useSession} from "next-auth/react"
import {useEffect,useState} from "react"
export default function SocialAlerts(){
 const {data}=useSession()
 const id=(data?.user as {id?:string})?.id
 const [alerts,update]=useState<{id:string;calls:number;messages:number;requests:number}>()
 useEffect(()=>{
  if(!id)return
  const controller=new AbortController()
  let pending=false
  async function refresh(){
   if(pending||document.hidden)return
   pending=true
   try{
    const r=await fetch("/api/v1/creators/alerts",{cache:"no-store",signal:controller.signal})
    if(!r.ok)throw Error()
    const x=(await r.json()).data
    if(!controller.signal.aborted)update({...x,id})
   }catch{if(!controller.signal.aborted)update(undefined)}finally{pending=false}
  }
  void refresh()
  const timer=setInterval(refresh,30000)
  document.addEventListener("visibilitychange",refresh)
  return ()=>{controller.abort();clearInterval(timer);document.removeEventListener("visibilitychange",refresh)}
 },[id])
 if(!id||alerts?.id!==id||!(alerts.calls||alerts.messages||alerts.requests))return null
 return <a aria-live="polite" className="text-teal-200 text-sm" href={"/trust/creators?view="+(alerts.calls?"live":"friends")}>
 {[alerts.calls&&alerts.calls+" incoming call(s)",alerts.messages&&alerts.messages+" unread",alerts.requests&&alerts.requests+" friend request(s)"].filter(Boolean).join(" · ")}</a>
}
