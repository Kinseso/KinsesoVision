"use client"
import {useState} from "react"
import {signOut} from "next-auth/react"

export default function CloseAccount(){
 const [busy,lock]=useState(false),[message,say]=useState(""),[closed,finish]=useState(false)
 return <details className="mt-6 border-t pt-4">
  <summary className="cursor-pointer font-bold">Close account and request erasure</summary>
  <p>Export your evidence and personal data first. Closing removes your password and ends account access on the next session check. You cannot undo this in Settings.</p>
  <p>Account records, public content, stored evidence and backups are not instantly erased. They need separate review for deletion and retention duties. Local browser files stay on your device. This does not cancel subscriptions.</p>
  <p>To keep access during review, use Request account deletion above instead. Staff and accounts with billing commitments must use that option.</p>
  {!closed&&<form method="post" className="grid gap-3 mt-3" onSubmit={async e=>{
   e.preventDefault()
   if(busy||!window.confirm("Close your sign-in now and request erasure? You will lose account access."))return
   const form=e.currentTarget
   const body=Object.fromEntries(new FormData(form))
   form.reset()
   lock(true);say("")
   try{
    const r=await fetch("/api/v1/account-close",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store",redirect:"error"})
    const data=await r.json()
    if(!r.ok){say(data.message||"Unable to close this account.");return}
    finish(true);say(data.message)
    await signOut({redirect:false}).catch(()=>null)
    window.location.replace("/login?closed=1")
   }catch{say("Could not confirm the result. Check your sign-in status before retrying.")}
   finally{lock(false)}
  }}>
   <label>Confirm account email<input name="email" required type="email" autoComplete="username"/></label>
   <label>Current password<input name="password" required type="password" autoComplete="current-password"/></label>
   <label>Type DELETE to confirm<input name="confirm" required pattern="DELETE" autoComplete="off"/></label>
   <button className="danger" type="submit" disabled={busy}>{busy?"Closing…":"Close my account"}</button>
  </form>}
  <p role="status">{message}</p>
 </details>
}
