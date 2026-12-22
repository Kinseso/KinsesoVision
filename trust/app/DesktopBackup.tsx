"use client"
import {useCallback,useEffect,useRef,useState} from "react"
import {Laptop,ShieldCheck} from "lucide-react"
import styles from "./DesktopBackup.module.css"

type Connection={state:"off"|"pending"|"connected";expires?:number;code?:string;lastSeen?:number;lastVerified?:number}
const api="/api/v1/desktop-backup"
const when=(value?:number)=>value?new Date(value).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"}):"None yet"

export default function DesktopBackup({owner,capacity,refresh}:{
 owner:string;capacity:number;refresh:()=>Promise<void>
}){
 const [open,setOpen]=useState(false)
 const [connection,show]=useState<Connection>()
 const [busy,wait]=useState(false)
 const [consent,agree]=useState(false)
 const [error,problem]=useState("")
 const [copy,note]=useState("")
 const active=useRef(false)
 const visible=useRef(false)
 const host=typeof window!=="undefined"&&["www.kinsesogroups.co.uk","localhost","127.0.0.1"].includes(window.location.hostname)
 const update=useCallback(async(action:"issue"|"status"|"revoke")=>{
  if(active.current)return
  active.current=true
  wait(true);problem("")
  try{
   const response=await fetch(api+"?action="+action,{method:"POST",cache:"no-store",redirect:"error",
    headers:{"Content-Type":"application/json"},body:JSON.stringify({owner,consent:action==="issue"&&consent})})
   const data=await response.json()
   if(!response.ok||!data?.state)throw Error(data?.error||"Check your connection and try again.")
   if(!visible.current)return
   show(current=>data.state==="pending"&&current?.state==="pending"&&current.expires===data.expires?
    {...data,code:current.code}:data)
   if(action!=="status"||data.state!=="pending"){note("");agree(false)}
  }catch(err){
   if(visible.current)problem(err instanceof Error?err.message:"Cannot check the connection. Try again.")
  }finally{active.current=false;wait(false)}
 },[owner,consent])
 useEffect(()=>{
  const hide=()=>{visible.current=false;show(undefined);note("");setOpen(false);agree(false)}
  window.addEventListener("pagehide",hide)
  return ()=>window.removeEventListener("pagehide",hide)
 },[])
 useEffect(()=>{
  if(!open||!connection?.expires)return
  const timer=window.setInterval(()=>{
   if(document.visibilityState==="visible")void update("status")
  },connection.state==="pending"?8_000:60_000)
  return ()=>window.clearInterval(timer)
 },[connection?.expires,connection?.state,open,update])
 useEffect(()=>{
  if(connection?.lastVerified)void refresh().catch(()=>problem("Reload the Vault to see new recordings."))
  // The Vault recreates refresh on render. Only fetch on a new verification.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[connection?.lastVerified])
 return <details className={styles.panel} open={open} onToggle={e=>{
  const next=e.currentTarget.open
  if(next===visible.current)return
  visible.current=next;setOpen(next);note("");agree(false);show(undefined);problem("")
  if(next&&host)void update("status")
 }}>
  <summary><Laptop size={21} aria-hidden/> Back up with the browser closed</summary>
  {open&&(host?<div>
   <p>Use one computer for up to 24 hours. Leave the desktop helper running, the computer awake and online, and the recordings folder connected. Signing out of the browser leaves the helper running.</p>
   {connection?.state==="off"&&capacity>0&&<>
    <ol>
     <li>On a trusted computer, <a href={api} download="TrustCloud-Backup.py">download the desktop helper</a> and open it with <a href="https://www.python.org/downloads/" target="_blank" rel="noreferrer">Python 3.10 or later</a> with Tk. If you already have the Windows pilot ZIP, extract it and open TrustCloud-Backup.exe instead.</li>
     <li>Select <strong>Choose folder</strong> in the helper. Use a dedicated sample folder. Select <strong>Check folder</strong> to check compatibility locally before uploading. Keep the originals. The limit is 16 MB per video.</li>
     <li>Create a code below and paste it only into your own helper. Confirm permission in the helper and choose <strong>Start backup</strong>. Look for <strong>Saved now</strong> or <strong>Already in Vault</strong> next to each recording.</li>
    </ol>
    <label><input type="checkbox" checked={consent} onChange={e=>agree(e.target.checked)}/><span>I have permission to upload existing and new sample videos, including audio, to this Vault.</span></label>
    <button type="button" disabled={busy||!consent} onClick={()=>void update("issue")}>Create pairing code</button>
   </>}
   {connection?.state==="off"&&!capacity&&<p>Recording storage is unavailable.</p>}
   <div role="status">
    {connection?.state==="pending"&&<>
     <p><strong>Waiting for your computer</strong> · Code expires {when(connection.expires)}</p>
     {connection.code?<><input type="password" readOnly autoComplete="off" aria-label="Desktop pairing code" value={connection.code} onFocus={e=>e.target.select()}/>
      <button type="button" onClick={async()=>{
       try{await navigator.clipboard.writeText(connection.code!);note("Copied. Paste into your own helper only.")}
       catch{note("Select the code above and copy it manually.")}
      }}>Copy code</button><p>{copy}</p></>:<p>If you did not copy the code, cancel it and create another.</p>}
    </>}
    {connection?.state==="connected"&&<>
     <p><strong><ShieldCheck aria-hidden size={17}/> Computer paired</strong> · Uploads allowed until {when(connection.expires)}</p>
     <p>Last contact · {when(connection.lastSeen)}<br/>Last verified file · {when(connection.lastVerified)}</p>
     {Date.now()-(connection.lastSeen||0)>240000&&<p>No recent contact. Check that the computer and helper are running.</p>}
    </>}
    {!connection&&!error&&<p>Checking desktop access…</p>}
   </div>
   {error&&<p role="alert">{error}</p>}
   {(connection?.state!=="off"||error)&&<button type="button" className={styles.light} disabled={busy} onClick={()=>void update("status")}>Check connection</button>}
   {connection&&connection.state!=="off"&&<button type="button" className={styles.light} disabled={busy} onClick={()=>void update("revoke")}>
    {connection.state==="pending"?"Cancel code":"Disconnect computer"}
   </button>}
  </div>:<p>The desktop helper connects only to the main Kinseso website. Use browser backup here.</p>)}
 </details>
}
