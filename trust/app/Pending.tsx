"use client"
import {useState} from "react"
import {fingerprint} from "../lib/check-copy"
import type {Segment} from "../lib/spool"
import {recoveryCopy,recoveryBundle,recoveryGroups} from "../lib/recovery"
export default function Pending({items}:{items:Segment[]}){
 const [working,set]=useState(false),[status,say]=useState("")
 const [hash,remember]=useState("")
 const groups=recoveryGroups(items)
 async function backup(item:Segment,batch?:Segment[]){
  set(true);remember("");say("Preparing local copy…")
  try{
   const blob=batch?await recoveryBundle(batch):await recoveryCopy(item)
   const digest=await fingerprint(blob).catch(()=>"")
   const link=document.createElement("a")
   link.href=URL.createObjectURL(blob)
   link.download=(batch?"unverified-batch-":"unverified-")+item.capture+".zip"
   link.click()
   remember(digest)
   setTimeout(()=>URL.revokeObjectURL(link.href),60000)
   say("Download requested. Confirm the file is saved. This does not remove the queued clip.")
  }catch{say("Could not prepare a copy. Keep this browser’s site data and retry.")}
  finally{set(false)}
 }
 return <details>
  <summary>Recover pending clips</summary>
  <p>Unverified local recordings. Each ZIP contains the original clip and a SHA-256 checksum. Downloads are unencrypted. Use private storage and keep this site’s data until uploads are verified.</p>
  {items.length>1&&<div>
   <p>Save groups of up to 16 MB. Each ZIP includes the clips and a manifest of capture times and SHA-256 checksums. Check each download before clearing any local data.</p>
   {groups.map((group,i)=><button type="button" key={group[0].capture} disabled={working}
    onClick={()=>void backup(group[0],group)}>Save group {i+1} of {groups.length} · {group.length} {group.length===1?"clip":"clips"}</button>)}
  </div>}
  <ul>{items.map(item=><li key={item.capture}>
   <button disabled={working} type="button" onClick={()=>void backup(item)}>Save local copy · {new Date(item.capture).toLocaleString()} · {(item.data.size/1e6).toFixed(2)} MB</button>
  </li>)}</ul>
  <output>{status}</output>
  {hash&&<p>Last requested ZIP SHA-256 · Save separately
   <code style={{display:"block",overflowWrap:"anywhere"}}>{hash}</code></p>}
 </details>
}
