import {formats,extension,isFormat,matchesFormat,type Format} from "./video-files.ts"
import {caseClipLimit,sources,validMarkers,validSources,type CaseSources,type Marker} from "./case-timeline.ts"
import {maxBundleBytes,recoveryBundle,recoveryCopy} from "./recovery.ts"
import {archive} from "./archive.ts"
import type {Segment} from "./spool"

export const maxZipBytes=maxBundleBytes+65536
export async function fingerprint(file:Blob){
 const hash=await crypto.subtle.digest("SHA-256",await file.arrayBuffer())
 return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("")
}

function requireValid(value:unknown):asserts value{
 if(!value)throw Error("Unsupported or damaged recording backup")
}

type Clip = {ext?:Format;id:string; capture:number; bytes:number; sha256:string; status:string}
type Case = CaseSources & {id:string; rev:number; clip:string; title:string}

function matchesRecording(item:Case, clip:Pick<Clip,"sha256"|"capture"|"bytes">){
 const saved=item.recording
 return saved===undefined || (saved && saved.sha256===clip.sha256 &&
  saved.bytes===clip.bytes && saved.capture===clip.capture)
}
type Report = {
 sha256:string; bytes:number; caseSHA256?:string;
 clips:{file:string;bytes:number;captureUTC:string;timeSource?:string;sha256:string;main?:boolean}[]
}
const jsonBytes=(value:unknown)=>new TextEncoder().encode(JSON.stringify(value,null,2))

// The case file contains only the saved incident. Never include a playback
// grant, upload credentials, or the account's unrelated audit activity.
export async function caseArchive(item:Case, clip:Clip, video:Blob){
 requireValid(!item.context?.length && matchesRecording(item,clip) && item.clip===clip.id && typeof item.title==="string" && Number.isSafeInteger(item.rev) &&
  clip.status==="Verified" && video.size>0 && clip.bytes===video.size && video.size<=maxBundleBytes &&
  Number.isSafeInteger(clip.capture) && clip.capture>0 && await fingerprint(video)===clip.sha256)
 const data=jsonBytes(item)
 requireValid(data.length<=65536)
 const manifest={format:"kinseso-case-v1",id:clip.id,capture:clip.capture,bytes:clip.bytes,sha256:clip.sha256,
  caseId:item.id,revision:item.rev,caseSHA256:await fingerprint(new Blob([data]))}
 return archive([["original."+(clip.ext??"webm"),new Uint8Array(await video.arrayBuffer())],
   ["case.json",data],["manifest.json",jsonBytes(manifest)]])
}

export type CaseSummary={title:string;version:number;status:string;notes:string}
function summary(item:Case & {status?:unknown;notes?:unknown}):CaseSummary {
 return {
   title:typeof item.title==="string"?item.title.slice(0,256):"Saved case",
   version:item.rev+1,
   status:typeof item.status==="string"?item.status.slice(0,40):"",
   notes:typeof item.notes==="string"?item.notes.slice(0,1500):""
 }
}
export type CheckedClip={modified?:boolean;video:Blob; capture:number; main:boolean; moments:Marker[]}
const partName=(i:number,ext:Format="webm")=>"clip-"+String(i+1).padStart(2,"0")+"."+ext

// The case holds the locked main reference and server-selected supporting
// references. Never accept a subset of them as a complete timeline.
export async function timelineArchive(item:Case, videos:Map<string,Blob>) {
 requireValid(typeof item.id==="string" && item.id && typeof item.title==="string" &&
   Number.isSafeInteger(item.rev) && item.rev>=0 && Array.isArray(item.context) &&
   item.context.length>=1 && item.context.length<caseClipLimit)
 const rows=sources(item)
 requireValid(validSources(rows) && rows.length===videos.size && validMarkers(item.moments??[],item.context))
 const entries:[string,Uint8Array][]=[]
 const clips=[]
 for(const [i,ref] of rows.entries()){
  const video=videos.get(ref.id)
  requireValid(video && video.size===ref.bytes && await fingerprint(video)===ref.sha256)
  const file=partName(i,ref.ext)
  entries.push([file,new Uint8Array(await video.arrayBuffer())])
  clips.push({file,id:ref.id,main:ref.id===item.clip,captureUTC:new Date(ref.capture).toISOString(),
   bytes:ref.bytes,sha256:ref.sha256,...(ref.ext?{timeSource:"File modified"}:{})})
 }
 const data=jsonBytes(item)
 requireValid(data.length<=56000)
 const manifest={format:"kinseso-case-v2",caseId:item.id,revision:item.rev,main:item.clip,
   caseSHA256:await fingerprint(new Blob([data])),clips}
 entries.push(["case.json",data],["manifest.json",jsonBytes(manifest)])
 const zip=archive(entries)
 requireValid(zip.size<=maxZipBytes)
 return zip
}

// Parsing only accepts our store-only ZIP layout. Provide local slices to
// the caller only after all hashes and the complete directory have matched.
export async function inspectCopy(file:Blob,onCase?:(clips:CheckedClip[],details:CaseSummary)=>void):Promise<Report>{
 requireValid(file.size>0&&file.size<=maxZipBytes)
 const parts:Blob[]=[]
 let originalName=""
 const binary=new DataView(await file.arrayBuffer())
 const clips:Segment[]=[]
 let original:Uint8Array<ArrayBuffer>|undefined,record:Uint8Array<ArrayBuffer>|undefined
 let offset=0,bytes=0
 const decoder=new TextDecoder("utf-8",{fatal:true})
 while(offset+30<=binary.byteLength&&binary.getUint32(offset,true)===0x04034b50){
  const length=binary.getUint32(offset+18,true)
  const nameLength=binary.getUint16(offset+26,true)
  const start=offset+30+nameLength
  const end=start+length
  requireValid(length&&nameLength<=64&&end<=binary.byteLength&&
   binary.getUint32(offset+6,true)===0&&binary.getUint16(offset+28,true)===0&&
   length===binary.getUint32(offset+22,true))
  const name=decoder.decode(new Uint8Array(binary.buffer,offset+30,nameLength))
  const data=new Uint8Array(binary.buffer,start,length)
  const ext=extension(name)
  if(parts.length || (offset===0 && ext && name===partName(0,ext))){
   offset=end
   if(!record && ext && name===partName(parts.length,ext)){
    bytes+=length
    requireValid(bytes<=maxBundleBytes && parts.length<caseClipLimit)
    if(ext!=="webm")requireValid(matchesFormat(data.slice().buffer,ext))
    parts.push(file.slice(start,end,formats[ext]))
    continue
   }
   if(!record && name==="case.json"){
    requireValid(parts.length>=2 && length<=56000)
    record=data
    continue
   }
   requireValid(record && name==="manifest.json" && length<=8192)
   const item=JSON.parse(decoder.decode(record)) as Case
   const rows=sources(item)
   requireValid(rows.length===parts.length)
   const rebuilt=await timelineArchive(item,new Map(rows.map((row,i)=>[row.id,parts[i]])))
   const sha256=await fingerprint(file)
   requireValid(rebuilt.size===file.size && await fingerprint(rebuilt)===sha256)
   const manifest=JSON.parse(decoder.decode(data))
   onCase?.(rows.map((row,i)=>({
    video:parts[i],main:row.id===item.clip,capture:row.capture,...(row.ext?{modified:true}:{}),
    moments:(item.moments??[]).filter(m=>(m.clip??item.clip)===row.id)
   })),summary(item))
   return {sha256,bytes,caseSHA256:manifest.caseSHA256,clips:manifest.clips}
  }
  if(offset===0&&ext&&name==="original."+ext){
   originalName=name
   if(ext!=="webm")requireValid(matchesFormat(data.slice().buffer,ext))
   requireValid(length<=maxBundleBytes)
   original=data
   offset=end
   continue
  }
  offset=end
  if(original){
   if(name==="case.json"&&!record){
    requireValid(length<=65536)
    record=data
    continue
   }
   requireValid(name==="manifest.json"&&length<=65536)
   const meta=JSON.parse(decoder.decode(data))
   const originalExt=extension(originalName)
   requireValid(isFormat(originalExt))
   const video=new Blob([original],{type:formats[originalExt]})
   requireValid(typeof meta.id==="string"&&meta.id.length>0&&meta.bytes===video.size&&
     Number.isSafeInteger(meta.capture)&&meta.capture>0&&meta.sha256===await fingerprint(video))
   const entries:[string,Uint8Array][]=[[originalName,original]]
   let saved:Case|undefined
   if(record){
    const item=JSON.parse(decoder.decode(record))
    requireValid(!item.context?.length&&meta.format==="kinseso-case-v1"&&typeof item.id==="string"&&item.id.length>0&&
     matchesRecording(item,meta)&&item.id===meta.caseId&&item.clip===meta.id&&Number.isSafeInteger(item.rev)&&item.rev===meta.revision&&
     meta.caseSHA256===await fingerprint(new Blob([record])))
    requireValid(validMarkers(item.moments??[]) && meta.capture<=8640000000000000)
    requireValid((item.recording?.ext??"webm")===originalExt)
    saved=item
    entries.push(["case.json",record])
   }else requireValid((meta.ext??"webm")===originalExt && meta.status==="Verified"&&meta.format===undefined&&meta.caseSHA256===undefined)
   entries.push(["manifest.json",data])
   const sha256=await fingerprint(file)
   requireValid(await fingerprint(archive(entries))===sha256)
   if(saved)onCase?.([{video,main:true,capture:meta.capture,...(meta.ext||saved.recording?.ext?{modified:true}:{}),
     moments:saved.moments??[]}],summary(saved))
   return {sha256,bytes:video.size,...(record?{caseSHA256:meta.caseSHA256}:{}),
    clips:[{file:originalName,bytes:video.size,captureUTC:new Date(meta.capture).toISOString(),sha256:meta.sha256,...(meta.ext||saved?.recording?.ext?{timeSource:"File modified"}:{})}]}
  }
  if(name==="manifest.json"||name==="local-copy.json"){
   requireValid(length<=32768&&clips.length>0)
   const manifest=JSON.parse(decoder.decode(new Uint8Array(binary.buffer,start,length)))
   const single=name==="local-copy.json"
   if(single){
    requireValid(clips.length===1&&clips[0].capture===0)
    clips[0].capture=Date.parse(manifest.captureUTC)
   }
   // Rebuilding also checks CRCs, data lengths, timestamps, order, every SHA-256,
   // the central directory and absence of duplicate or appended content.
   const rebuilt=single?await recoveryCopy(clips[0]):await recoveryBundle(clips)
   const sha256=await fingerprint(file)
   requireValid(rebuilt.size===file.size&&await fingerprint(rebuilt)===sha256)
   return {sha256,bytes,clips:single?[{file:"pending.webm",...manifest}]:manifest.clips} as {
    sha256:string;bytes:number;clips:{file:string;bytes:number;captureUTC:string;sha256:string;main?:boolean}[]
   }
  }
  const match=/^pending-([1-9][0-9]{0,15})\.webm$/.exec(name)
  requireValid(name==="pending.webm"||match)
  bytes+=length
  requireValid(bytes<=maxBundleBytes&&clips.length<40)
  clips.push({capture:match?Number(match[1]):0,motion:0,data:file.slice(start,end,"video/webm")})
 }
 throw Error("Missing recording manifest")
}
