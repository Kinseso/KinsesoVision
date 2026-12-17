"use client";
import { SessionProvider, useSession, signOut } from "next-auth/react";
import {accountName} from "./lib/accountName"
import {useState} from "react";

type Account={id:string; staffVerified?:boolean; adminVerified?:boolean; chiefVerified?:boolean; enrolledMember?:boolean; canAdmin?:boolean}
const roles={member:"Member",staff:"Staff",admin:"Administrator"}
type Mode=keyof typeof roles
function mode(user:Account):Mode {
  return user.adminVerified?"admin":user.staffVerified?"staff":"member"
}

function SwitchRole({user,open}:{user:Account;open:boolean}){
  const [target,setTarget]=useState<Mode|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState("")
  const {update}=useSession()
  const current=mode(user)
  async function change(next:Mode,otp?:string){
    if(busy)return
    setBusy(true)
    setError("")
    try{
      const result=(await update({action:"switchRole",owner:user.id,target:next,otp}))?.user as Account|undefined
      if(result?.id===user.id&&mode(result)===next){
        window.location.replace(next==="member"?"/":"/admin")
        return
      }
      setError("Role unchanged. Check your access and use a fresh code. After repeated attempts, wait 15 minutes.")
    }catch{
      setError("Unable to confirm the change. Reload to check your current role.")
    }
    setBusy(false)
  }
  return <section aria-label="Switch role" className="grid gap-2 border-b border-zinc-600 pb-3">
    <strong>Switch role</strong>
    <span className="text-sm text-teal-200">Signed in as {user.chiefVerified?"Chief administrator":roles[current]}</span>
    {open&&target?<form className="grid gap-2" onSubmit={e=>{
      e.preventDefault()
      const input=e.currentTarget.querySelector("input")!
      void change(target,input.value)
      input.value=""
    }}>
      <label className="text-sm">Fresh authenticator code for {roles[target]}
        <input required autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" className="block w-full rounded bg-white text-black p-2 mt-2"/>
      </label>
      <small>Wait for a new six-digit code if you just used one.</small>
      <button disabled={busy} className="rounded bg-blue-700 p-3">Switch to {roles[target]}</button>
      <button type="button" disabled={busy} className="p-2" onClick={()=>{setTarget(null);setError("")}}>Cancel</button>
    </form>:(Object.keys(roles) as Mode[]).filter(r=>r!=="admin"||user.canAdmin).map(r=>
      <button key={r} type="button" disabled={busy||current===r} aria-pressed={current===r}
        className={current===r?"rounded p-3 text-left bg-teal-200 text-black":"rounded p-3 text-left bg-zinc-700 hover:bg-blue-700"}
        onClick={()=>{
          setError("")
          if(r==="member"||current==="admin")void change(r)
          else setTarget(r)
        }}>{roles[r]}{current===r?" ✓":""}</button>)}
    {busy&&<span role="status">Switching…</span>}
    {error&&<span role="alert" className="text-sm text-rose-200">{error}</span>}
    {user.staffVerified&&<a href="/admin">{user.adminVerified?"Administrator dashboard":"Staff dashboard"}</a>}
  </section>
}

export default function AccountMenu() {
  const [open,setOpen]=useState(false)
  const {data, status} = useSession();
  if (!data && status === "loading") return <span aria-label="Checking account" />;
  if (!data) return <div className="flex gap-3 items-center">
    {/* Load a new document so the browser applies the account security policy. */}
    <a href="/login">Login</a>
    <a href="/register" className="rounded-lg bg-blue-600 px-4 py-2">Register</a>
  </div>;
  const user=data.user as Account
  return <details onToggle={e=>setOpen(e.currentTarget.open)} className="relative shrink-0">
    <summary className="cursor-pointer max-w-36 truncate rounded-lg bg-blue-700 px-3 py-2"><bdi>{accountName(data.user?.name) || "My account"}</bdi> ▾</summary>
    <div className="absolute max-h-[70dvh] overflow-y-auto z-50 top-full right-0 mt-2 grid gap-4 w-64 max-w-[calc(100vw-2rem)] rounded-xl bg-zinc-900 text-white p-5 shadow-lg">
      {(user?.enrolledMember||user?.staffVerified)&&<SwitchRole key={user.id+mode(user)+open} user={user} open={open}/>}
      <a href="/trust/app/dashboard">Dashboard</a>
      <a href="/trust/creators?view=friends">Friends</a>
      <a href="/trust/creators?view=earnings">Earnings</a>
      <a href="/trust/app/settings">Settings</a>
      <a href="/orders">My orders</a>
      <a href="/payments">Payments</a>
      <button className="text-left" onClick={()=>void signOut({callbackUrl:"/login"})}>Sign out</button>
    </div>
  </details>;
}
export function SessionBoundary({children}:{children:React.ReactNode}){
  return <SessionProvider refetchInterval={300}>{children}</SessionProvider>;
}
