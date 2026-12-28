import {extension,formats,importBytes,matchesFormat,partBytes} from "./video-files.ts"
import {fingerprint} from "./check-copy.ts"
export const views=["Unassigned","Front","Left","Right","Rear","Cabin","Other"] as const
export type View=typeof views[number]
export type Review={file:File,ext:keyof typeof formats,sha256:string,view:View,from?:number,to?:number}
export const reviewLimit=4
// Authenticate nothing about the device. Check the exported bytes and never infer capture time.
export async function readClip(file:File,signal:AbortSignal):Promise<Review>{
 signal.throwIfAborted()
 if(file.size>importBytes)throw Error("Over 16 MB. Keep the original and choose a short sample.")
 if(!file.size)throw Error("This file is empty.")
 const ext=extension(file.name)
 if(!ext||!matchesFormat(await file.slice(0,partBytes).arrayBuffer(),ext))
  throw Error("File type or header not recognised. Keep the original.")
 signal.throwIfAborted()
 const sha256=await fingerprint(file)
 signal.throwIfAborted()
 return {file,ext,sha256,view:"Unassigned"}
}
export function setPoint(clip:Review,key:"from"|"to",t:number,total:number){
 if(!Number.isFinite(total)||total<=0||!Number.isFinite(t)||t<0||t>total)throw Error("Choose a position inside the video.")
 const point=Math.round(t*1000)
 if(!Number.isSafeInteger(point))throw Error("Unsupported timestamp.")
 const next={...clip,[key]:point}
 if(next.from!=null&&next.to!=null&&next.from>=next.to)throw Error("The end must be later than the start.")
 return next
}
export function notes(clips:Review[]){
 return {format:"Kinseso local camera review v1",reviewedUTC:new Date().toISOString(),
  scope:"Local file checks only. Times are offsets in each file. No claim about capture time, source authenticity or cloud status.",
  items:clips.map(({file,ext,sha256,view,from,to},i)=>({
   position:i+1,view,container:ext,bytes:file.size,sha256,startMs:from??null,endMs:to??null
  }))}
}
