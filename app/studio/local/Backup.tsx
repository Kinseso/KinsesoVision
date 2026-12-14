"use client"
import styles from "../studio.module.css"
import {useEffect,useRef,useState} from "react"
import {seal,unseal,type LocalMedia} from "../../lib/creative/backup"
import type {Project} from "../../lib/creative/project"
import {download} from "../render"
import {recovery} from "./recovery"

type Props={project:Project,assets:LocalMedia[],rights:boolean,restore:(p:Project,assets:LocalMedia[])=>void}
export default function Backup({project,assets,rights,restore}:Props){
 const [password,enter]=useState(""),[message,status]=useState(""),[working,lock]=useState(false)
 const [auto,enable]=useState(false)
 const version=useRef<string|null>(null)
 const queue=useRef(Promise.resolve())
 const valid=password.trim().length>=12&&rights

 useEffect(()=>{
  if(!auto)return
  if(!rights){enable(false);enter("");status("Recovery paused. The last saved copy remains.");return}
  let active=true
  status("Changes waiting to save…")
  const timer=setTimeout(()=>{
   queue.current=queue.current.then(async()=>{
    if(!active)return
    const archive=await seal(project,assets,password)
    if(!active)return
    const next=await recovery({expected:version.current,archive})
    version.current=next!.version
    if(active)status("Encrypted recovery saved on this device.")
   }).catch(()=>{
    if(active){
     enable(false);enter("")
     status("Autosave stopped. Check for another saved draft, storage space or unsupported media. Download a backup before leaving.")
    }
   })
  },1200)
  return ()=>{active=false;clearTimeout(timer)}
 },[auto,project,assets,password,rights])

 async function perform(action:"save"|"open"|"recover"|"forget",file?:File){
  if(working||(!valid&&action!=="forget"))return
  lock(true)
  try{
   await queue.current
   if(action==="save"){
    download(await seal(project,assets,password),"creative.kcp")
    status("Encrypted download requested. Keep the passphrase separately.")
    return
   }
   const stored=file?null:await recovery()
   if(!stored&&!file){status("No recovery copy on this device.");return}
   if(action==="forget"){
    if(stored&&window.confirm("Delete the encrypted recovery copy on this browser? This cannot be undone.")){
     await recovery({expected:stored.version,archive:null})
     version.current=null;status("Recovery copy deleted.")
    }
    return
   }
   const next=await unseal(file??stored!.archive,password)
   if(!window.confirm("Replace your timeline and media with this saved project?"))return
   restore(next.project,next.assets)
   version.current=stored?.version??null
   status("Project restored. Review and approve each scene again.")
  }catch{
   status(action==="save"?"Backup failed. Check media formats and the 32 MB total limit.":
    action==="forget"?"Could not delete this copy. Check whether it changed in another tab.":
    "Could not open this copy. Check the passphrase, file and browser storage.")
  }finally{lock(false);if(!auto)enter("")}
 }
 return <details className={styles.backup}>
  <summary>Encrypted backup & recovery</summary>
  <p>Save the timeline and media together, up to 32 MB of media. Use a unique passphrase of at least 12 characters. Lost passphrases cannot be reset.</p>
  <label>Backup passphrase<input type="password" autoComplete="new-password" maxLength={256} disabled={working||auto}
   value={password} onChange={e=>enter(e.target.value)}/></label>
  {!rights&&<p>Confirm rights and consent above to save or open projects.</p>}
  <button disabled={!valid||working} onClick={()=>perform("save")}>Download encrypted project</button>
  <label>Open encrypted project<input type="file" accept=".kcp" disabled={!valid||working||auto} onChange={e=>{
   const file=e.target.files?.[0];e.target.value=""
   if(file)void perform("open",file)
  }}/></label>
  <p>Optional autosave keeps one encrypted copy in this browser. Restore or delete the existing copy before starting another. Clearing browser data removes it.</p>
  <button disabled={working||(!valid&&!auto)} onClick={()=>{
   if(auto){enable(false);enter("");status("Autosave stopped. The last saved copy remains.")}
   else enable(true)
  }}>{auto?"Stop autosave":"Start autosave"}</button>
  <button disabled={!valid||working||auto} onClick={()=>perform("recover")}>Recover last save</button>
  <button disabled={working||auto} onClick={()=>perform("forget")}>Delete recovery copy</button>
  <output aria-live="polite">{message}</output>
 </details>
}
