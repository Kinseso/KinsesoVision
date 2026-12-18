// Each request fits the existing object and platform request limit. Keep a
// complete file small enough for the offline, encrypted case checker on phones.
import {maxBundleBytes} from "./recovery.ts"
export const partBytes=4_000_000
export const importBytes=maxBundleBytes
export const formats={
  mp4:"video/mp4", mov:"video/quicktime", m4v:"video/mp4", avi:"video/x-msvideo",
  webm:"video/webm", mkv:"video/x-matroska", ts:"video/mp2t", mts:"video/mp2t", m2ts:"video/mp2t"
} as const
export type Format=keyof typeof formats
export const extensions=Object.keys(formats) as Format[]
export function isFormat(value:unknown):value is Format {
  return typeof value==="string" && Object.hasOwn(formats,value)
}
export function extension(name:string){
  const ext=name.substring(name.lastIndexOf(".")+1).toLowerCase()
  return name.includes(".") && isFormat(ext)?ext:null
}
// A container signature is a compatibility check, not authentication of a scene.
// Do not derive the response MIME type or a download path from a client filename.
export function matchesFormat(raw:ArrayBuffer,ext:Format){
  const b=new Uint8Array(raw)
  if(b.length<32)return false
  const tag=(pos:number,size=4)=>String.fromCharCode(...b.subarray(pos,pos+size))
  const v=new DataView(raw)
  if(ext==="avi")return tag(0)==="RIFF" && tag(8)==="AVI " && tag(12)==="LIST" && tag(20)==="hdrl"
  if(ext==="webm"||ext==="mkv"){
    const header=new TextDecoder().decode(b.subarray(0,256))
    return v.getUint32(0)===0x1a45dfa3 && header.includes(ext==="webm"?"webm":"matroska")
  }
  if(ext==="ts"||ext==="mts"||ext==="m2ts"){
    return [[0,188],[4,192]].some(([off,stride])=>[0,1,2,3,4].every(i=>b[off+i*stride]===0x47))
  }
  const box=v.getUint32(0)
  if(box<8||box>raw.byteLength)return false
  if(tag(4)==="ftyp" && box>=16){
    return /^(isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV|qt  |dash|3gp[4-9]|XAVC|F4V |[ch]vc1)$/.test(tag(8))
  }
  return ext==="mov" && ["wide","moov","mdat","free"].includes(tag(4))
}
export type StoredClip={id:string;bytes:number;ext?:Format}
export function partCount(bytes:number){return Math.ceil(bytes/partBytes)}
export function partKey(id:string,n:number){return "clips/"+id+(n?"/"+n:"")}
export async function removeParts(bucket:R2Bucket,clip:StoredClip){
  for(let n=0;n<(clip.ext?partCount(clip.bytes):1);n++)await bucket.delete(partKey(clip.id,n))
}
export async function readOriginal(bucket:R2Bucket,clip:StoredClip){
  if(!Number.isSafeInteger(clip.bytes)||clip.bytes<=0||clip.bytes>(clip.ext?importBytes:partBytes))return null
  const all=new Uint8Array(clip.bytes)
  for(let n=0;n<partCount(clip.bytes);n++){
    const obj=await bucket.get(partKey(clip.id,n))
    if(!obj)return null
    const data=await obj.arrayBuffer()
    if(obj.size!==data.byteLength||data.byteLength!==Math.min(partBytes,clip.bytes-n*partBytes))return new ArrayBuffer(0)
    all.set(new Uint8Array(data),n*partBytes)
  }
  return all.buffer
}

export const views=["Unlabelled","Front","Left","Right","Rear","Cabin","Body camera","Doorbell","CCTV","Other"] as const
