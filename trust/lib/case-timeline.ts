import {isFormat,type Format} from "./video-files.ts"
import {maxBundleBytes} from "./recovery.ts"

export const caseClipLimit = 8
export const caseMomentLimit = 10
export type Stamp = {view?:string;ext?:Format;timeSource?:string;source?:string;capture:number; bytes:number; sha256:string}
export type Source = Stamp & {id:string}
export type Marker = {ms:number; note:string; clip?:string}
export type CaseSources = {clip?:string; recording?:Stamp; context?:Source[]; moments?:Marker[]}

// Tie-break by ID so cameras with equal timestamps export in the same order everywhere.
export function byCapture(a:Source,b:Source) {
  return a.capture-b.capture || (a.id<b.id?-1:a.id>b.id?1:0)
}
export function sources(item:CaseSources) {
  if(!item.clip || !item.recording) return []
  return [{...item.recording,id:item.clip},...(item.context??[])].sort(byCapture)
}
export function includesClip(item:CaseSources,id:string) {
  return item.clip===id || !!item.context?.some(c=>c.id===id)
}
export function validSources(rows:Source[]) {
  return rows.length>0 && rows.length<=caseClipLimit &&
    new Set(rows.map(c=>c.id)).size===rows.length &&
    rows.every(c=>!!c && (c.ext===undefined||isFormat(c.ext)) && typeof c.id==="string" && c.id.length>0 && c.id.length<=80 &&
      Number.isSafeInteger(c.capture) && c.capture>0 && c.capture<=8640000000000000 &&
      Number.isSafeInteger(c.bytes) && c.bytes>0 && typeof c.sha256==="string" && /^[0-9a-f]{64}$/.test(c.sha256)) &&
    rows.reduce((n,c)=>n+c.bytes,0)<=maxBundleBytes
}
// Existing markers without a clip ID always refer to the locked main clip.
export function validMarkers(rows:Marker[],context:Source[]=[]) {
  if(!Array.isArray(rows) || rows.length>caseMomentLimit)return false
  const last=new Map<string|undefined,number>()
  for(const row of rows){
    if(!row || (row.clip!==undefined && !context.some(c=>c.id===row.clip)) ||
      !Number.isInteger(row.ms) || row.ms<0 || row.ms>86400000 ||
      typeof row.note!=="string" || row.note.length>140 ||
      row.ms<=(last.get(row.clip)??-1))return false
    last.set(row.clip,row.ms)
  }
  return true
}

// Capture values are clip starts. Only compare a pair once the browser
// has measured the preceding clip. Different cameras may not agree.
export function transitionLabel(from:number,to:number,seconds?:number) {
  if(!seconds || !Number.isFinite(seconds) || seconds<=0)return "Previous duration unknown"
  const delta=Math.round(to-from-seconds*1000)
  const ms=Math.abs(delta)
  if(ms<250)return "Within 0.25 s of previous end"
  const span=ms<60000?(ms/1000).toFixed(2)+" s":
    (ms>=3600000?Math.floor(ms/3600000)+" h ":"")+Math.floor(ms/60000)%60+" min "+Math.floor(ms/1000)%60+" s"
  return (delta>0?"Estimated gap":"Estimated overlap")+" · "+span
}
