import {archive} from "./archive.ts"
import type {Segment} from "./spool"

// A checksum for a local copy does not establish provenance or cloud verification.
export async function recoveryCopy({capture,data}:Segment){
 if(!Number.isSafeInteger(capture)||capture<1||!data.size)throw Error("Invalid segment")
 const bytes=new Uint8Array(await data.arrayBuffer())
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),n=>n.toString(16).padStart(2,"0")).join("")
 const manifest={status:"unverified-local-copy",captureUTC:new Date(capture).toISOString(),bytes:bytes.length,sha256}
 return archive([["pending.webm",bytes],["local-copy.json",new TextEncoder().encode(JSON.stringify(manifest,null,2))]])
}

// Limit memory on mobile. Pack a snapshot without deleting or changing queued items.
export const maxBundleBytes=16000000
export function recoveryGroups(items:Segment[]){
 const groups:Segment[][]=[]
 let size=0
 for(const clip of [...items].sort((a,b)=>a.capture-b.capture)){
  if(!groups.length||size+clip.data.size>maxBundleBytes){groups.push([]);size=0}
  groups[groups.length-1].push(clip)
  size+=clip.data.size
 }
 return groups
}
export async function recoveryBundle(items:Segment[]){
 if(!items.length||items.length>40||items.reduce((n,x)=>n+x.data.size,0)>maxBundleBytes)throw Error("Invalid bundle size")
 const files:[string,Uint8Array][]=[]
 const clips=[]
 const stamps=new Set<number>()
 for(const {capture,data} of [...items].sort((a,b)=>a.capture-b.capture)){
  if(!Number.isSafeInteger(capture)||capture<1||!data.size||stamps.has(capture))throw Error("Invalid clip")
  stamps.add(capture)
  const bytes=new Uint8Array(await data.arrayBuffer())
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),n=>n.toString(16).padStart(2,"0")).join("")
  const file="pending-"+capture+".webm"
  files.push([file,bytes])
  clips.push({file,captureUTC:new Date(capture).toISOString(),bytes:bytes.length,sha256})
 }
 files.push(["manifest.json",new TextEncoder().encode(JSON.stringify({status:"unverified-local-copy",clips},null,2))])
 return archive(files)
}
