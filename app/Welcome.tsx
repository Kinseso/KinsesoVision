"use client"

import {useSession} from "next-auth/react"
import {useRef,useState,type FormEvent} from "react"
import {Pencil} from "lucide-react"
import {accountName,nameHint} from "./lib/accountName"

export default function Welcome(){
  const {data}=useSession()
  const user=data?.user as {id?:string;name?:string|null}|undefined
  return user?.id ? <Greeting key={user.id} owner={user.id} name={accountName(user.name)}/> : <h1>Explore Kinseso</h1>
}

function Greeting({owner,name}:{owner:string;name:string}){
  const {update}=useSession()
  const [editing,edit]=useState(false)
  const [busy,setBusy]=useState(false)
  const [message,notify]=useState("")
  const [error,warn]=useState("")
  const button=useRef<HTMLButtonElement>(null)
  function close(){
    edit(false)
    warn("")
    requestAnimationFrame(()=>button.current?.focus({preventScroll:true}))
  }
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(busy)return
    const next=accountName(new FormData(event.currentTarget).get("name"))
    if(!next)return warn(nameHint)
    setBusy(true)
    warn("")
    try{
      const result=await fetch("/api/v1/account-name",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({owner,name:next})
      })
      if(!result.ok)return warn((await result.json()).message||"Could not save your name.")
      const active=(await update({}))?.user as {id?:string;name?:string}|undefined
      if(active?.id!==owner||active.name!==next)return warn("Refresh the page to check your saved name.")
      close()
      notify("Name saved.")
    }catch{
      warn("Unable to confirm the change. Refresh to check your name.")
    }finally{setBusy(false)}
  }
  return <div id="welcome-name" className="mb-2 scroll-mt-28">
    <div className="flex flex-wrap items-center gap-x-2">
      <h1>{name?<>Welcome, <bdi>{name}</bdi></>:"Welcome back"}</h1>
      {!editing&&<button ref={button} type="button" title={name?"Edit welcome name":"Add your name"}
        aria-label={name?"Edit welcome name":"Add your name"}
        className="flex items-center gap-2 justify-center min-w-11 text-sm text-teal-200 rounded-full hover:bg-white/10"
        onClick={()=>{edit(true);notify("")}}><Pencil aria-hidden="true" size={16}/>{!name&&"Add your name"}</button>}
    </div>
    {editing&&<form onSubmit={save} className="grid gap-2 mb-4 p-4 rounded-xl bg-slate-950/60 border border-teal-300/30"
      onKeyDown={e=>{if(!busy&&e.key==="Escape")close()}}>
      <label htmlFor="welcome-input" className="font-semibold">What should we call you?</label>
      <input autoFocus required autoComplete="nickname" dir="auto" maxLength={100} defaultValue={name}
        id="welcome-input" name="name" aria-describedby="welcome-help" aria-invalid={!!error}
        className="rounded-lg border border-slate-400 w-full px-3 py-2 text-base" disabled={busy}/>
      <span className="text-sm text-slate-300" id="welcome-help">Shown on your home page and account menu. Your sign-in and Social Hub profile stay the same.</span>
      {error&&<span role="alert" className="text-sm text-rose-200">{error}</span>}
      <div className="flex flex-wrap gap-3">
        <button disabled={busy} className="bg-teal-200 text-slate-950 rounded-lg font-semibold px-4" type="submit">{busy?"Saving…":"Save name"}</button>
        <button disabled={busy} className="px-3" type="button" onClick={close}>Cancel</button>
      </div>
    </form>}
    <span className="text-teal-200 text-sm" role="status">{message}</span>
  </div>
}
