"use client"
import {useEffect,useState,type ReactNode} from "react"

export default function StaffSession({owner,admin,children}:{owner:string;admin:boolean;children:ReactNode}){
 const [locked,lock]=useState(true)
 useEffect(()=>{
  let active=true,request:AbortController|undefined
  function hide(){
   request?.abort()
   lock(true)
  }
  async function check(){
   if(document.hidden){hide();return}
   request?.abort()
   const current=request=new AbortController()
   const timeout=setTimeout(()=>current.abort(),8000)
   try{
    const response=await fetch("/api/auth/session",{cache:"no-store",redirect:"error",signal:current.signal})
    if(!response.ok)throw Error()
    const user=(await response.json()).user
    if(!active||current!==request||current.signal.aborted)return
    if(user?.id!==owner||user.staffVerified!==true||(admin&&user.adminVerified!==true)){
     lock(true)
     location.replace("/admin")
     return
    }
    lock(false)
   }catch{
    if(active&&current===request)lock(true)
   }finally{clearTimeout(timeout)}
  }
  const timer=setInterval(()=>{if(!document.hidden)void check()},30000)
  const resume=()=>{hide();void check()}
  document.addEventListener("visibilitychange",resume)
  window.addEventListener("pagehide",hide)
  window.addEventListener("pageshow",resume)
  if(!document.hidden)void check()
  return ()=>{
   active=false
   request?.abort()
   clearInterval(timer)
   document.removeEventListener("visibilitychange",resume)
   window.removeEventListener("pagehide",hide)
   window.removeEventListener("pageshow",resume)
  }
 },[owner,admin])
 return <>
  {locked&&<main className="mx-auto max-w-xl p-8 text-white">
   <h1>Checking staff access</h1>
   <p role="status">Private panels are hidden until your session is verified. If this persists, check your connection and reload.</p>
   <button onClick={()=>location.reload()}>Reload dashboard</button>
  </main>}
  <div hidden={locked} inert={locked}>{children}</div>
 </>
}
