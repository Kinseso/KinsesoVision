"use client"
import {useSession,signOut} from "next-auth/react"
import {useEffect,useRef,useState} from "react"
export default function Setup(){
 const {status}=useSession()
 const [key,setKey]=useState(""),[busy,lock]=useState(false),[note,say]=useState(""),[done,finish]=useState(false)
 const formRef=useRef<HTMLFormElement>(null)
 const request=useRef<AbortController|null>(null)
 const deadline=useRef(0)
 function clearSetup(){
  request.current?.abort()
  request.current=null
  deadline.current=0
  formRef.current?.reset()
  setKey("");lock(false);say("Setup details cleared. Enter your password to continue.")
 }
 useEffect(()=>{
  if(status!=="authenticated"){clearSetup();say("");return}
  const leaving=()=>clearSetup()
  const resume=()=>{if(deadline.current&&Date.now()>=deadline.current)clearSetup()}
  window.addEventListener("pagehide",leaving)
  document.addEventListener("visibilitychange",resume)
  return ()=>{
   request.current?.abort()
   window.removeEventListener("pagehide",leaving)
   document.removeEventListener("visibilitychange",resume)
  }
 },[status])
 useEffect(()=>{
  if(!key)return
  const timer=window.setTimeout(clearSetup,Math.max(0,deadline.current-Date.now()))
  return ()=>clearTimeout(timer)
 },[key])
 const button="rounded-xl bg-teal-300 text-slate-950 font-semibold p-3 disabled:opacity-50"
 return <main className="max-w-lg mx-auto p-6 my-8 rounded-2xl bg-slate-900 text-white space-y-5">
 <h1 className="text-3xl font-bold">Staff authenticator setup</h1>
 {done?<button className={button} onClick={()=>void signOut({callbackUrl:"/login"})}>Continue to staff sign-in</button>:status==="loading"?<p>Checking account…</p>:status!=="authenticated"?<p><a className="underline" href="/login">Sign in normally</a> with your invited account, then return to this page.</p>:
 <form method="post" ref={formRef} className="grid gap-4" onSubmit={async e=>{
  e.preventDefault()
  if(request.current)return
  if(key&&Date.now()>=deadline.current){clearSetup();return}
  const controller=new AbortController()
  request.current=controller
  const form=e.currentTarget
  const values=new FormData(form)
  say("");lock(true)
  try{
   const r=await fetch("/api/v1/staff-setup",{method:"POST",cache:"no-store",redirect:"error",signal:controller.signal,headers:{"Content-Type":"application/json"},body:JSON.stringify({password:values.get("password"),otp:values.get("otp"),action:key?"confirm":"start"})})
   const result=await r.json()
   if(controller.signal.aborted)return
   say(result.message)
   if(r.ok&&result.key){deadline.current=Date.now()+300000;setKey(result.key)}
   else if(r.ok){form.reset();setKey("");finish(true)}
  }catch{if(!controller.signal.aborted)say("Connection interrupted. Check your sign-in before retrying.")}
  finally{if(request.current===controller){request.current=null;lock(false)}}
 }}>
 <p>Only invited accounts can enrol. Keep your setup key and codes private. Never send them in chat or screenshots.</p>
 <label>Current Kinseso password<input required name="password" type="password" autoComplete="current-password" className="block w-full bg-slate-800 rounded-lg p-3"/></label>
 {key&&<>
 <p>In your authenticator, tap + and enter a setup key. Name it Kinseso and select time-based codes. Store a backup securely before confirming.</p>
 <p>Setup details clear in five minutes or when you leave this page. Clearing the display does not revoke the key.</p>
 <button className="underline text-left" type="button" onClick={clearSetup}>Clear setup details</button>
 <code className="select-all break-all text-teal-200">{key}</code>
 <label>Six-digit code<input required name="otp" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" className="block w-full bg-slate-800 rounded-lg p-3"/></label>
 <p>After activation, open Staff sign-in each time you log in and enter a fresh code. Staff sessions last 30 minutes.</p></>}
 <button disabled={busy} className={button}>{busy?"Checking…":key?"Confirm and activate":"Show private setup key"}</button>
 </form>}
 <p role="status">{note}</p>
 </main>
}
