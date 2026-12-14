"use client"
import {useEffect,useState} from "react"
export default function Access(){
 const [token,key]=useState(""),[mode,choose]=useState("reset"),[note,say]=useState(""),[busy,lock]=useState(false),[done,finish]=useState(false)
 useEffect(()=>{
  choose(new URLSearchParams(location.search).get("mode")==="register"?"register":"reset")
  if(location.hash){key(location.hash.slice(1));history.replaceState(null,"",location.pathname+location.search)}
 },[])
 return <form method="post" className="mx-auto mt-16 max-w-md p-6 grid gap-5 bg-slate-900 rounded-xl [&_input]:p-3 [&_input]:bg-slate-800" onSubmit={async e=>{
  e.preventDefault()
  const body=Object.fromEntries(new FormData(e.currentTarget))
  if(token&&body.password!==body.confirm)return say("The passwords differ.")
  lock(true)
  try{
   const r=await fetch("/api/auth/access",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...body,token,mode})})
   say((await r.json()).message)
   if(r.ok&&token)finish(true)
  }catch{say("Request failed. Please retry.")}
  finally{lock(false)}
 }}>
 <h1 className="text-2xl">{mode==="register"?"Confirm your email":"Reset password"}</h1>
 {!done&&<>{token?<>{mode==="register"&&<input name="name" maxLength={100} required placeholder="Your name"/>}
 <input type="password" autoComplete="new-password" name="password" required minLength={12} placeholder="New password · 12 characters minimum"/>
 <input type="password" autoComplete="new-password" name="confirm" required placeholder="Confirm password"/></>:<input name="email" type="email" required placeholder="Your email"/>}
 <button disabled={busy} className="bg-blue-700 rounded-lg p-3">{token?"Save password":note?"Resend link":"Send email link"}</button></>}
 <output>{note}</output><a href="/login">Sign in</a>
 </form>
}
