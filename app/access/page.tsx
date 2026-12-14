"use client"
import {useEffect,useState} from "react"
export default function Access(){
 const [token,key]=useState(""),[mode,choose]=useState(""),[note,say]=useState(""),[busy,lock]=useState(false),[done,finish]=useState(false)
 useEffect(()=>{
  const signup=new URLSearchParams(location.search).get("mode")==="register"
  if(signup&&!location.hash){location.replace("/register");return}
  choose(signup?"register":"reset")
  if(location.hash){key(location.hash.slice(1));history.replaceState(null,"",location.pathname+location.search)}
 },[])
 if(!mode)return <p role="status">Loading account details…</p>
 const signup=mode==="register"
 return <form method="post" className="mx-auto mt-16 max-w-md p-6 grid gap-5 text-white bg-slate-900 rounded-xl [&_input]:p-3 [&_input]:bg-slate-800 [&_input]:w-full" onSubmit={async e=>{
  e.preventDefault()
  if(busy||done)return
  const body=Object.fromEntries(new FormData(e.currentTarget))
  if(token&&!signup&&body.password!==body.confirm)return say("The passwords differ.")
  lock(true)
  try{
   const r=await fetch("/api/auth/access",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...body,token,mode})})
   say((await r.json()).message)
   if(r.ok&&token)finish(true)
  }catch{say("Request failed. Please retry.")}
  finally{lock(false)}
 }}>
 <h1 className="text-2xl">{signup?"Confirm your email":"Reset password"}</h1>
 {!done&&<>{signup?<p>Only confirm if you filled in the Kinseso registration form and chose your own password. Otherwise close this page.</p>:token?<><label>New password (12 characters minimum)
 <input type="password" autoComplete="new-password" name="password" required minLength={12}/></label>
 <label>Confirm password<input type="password" autoComplete="new-password" name="confirm" required minLength={12}/></label></>:<label>Registered email address<input name="email" autoComplete="email" type="email" required/></label>}
 <button disabled={busy} className="bg-blue-700 rounded-lg p-3">{busy?"Please wait…":signup?"Confirm my account":token?"Save password":"Send reset link"}</button></>}
 <output>{note}</output><a href="/login">Sign in</a>{!done&&<a href="/register">Create an account</a>}
 </form>
}
