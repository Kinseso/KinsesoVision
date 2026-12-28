import type {Review} from "./camera-review"
export type Pair=[Review,Review]
export function overlap(markA:number,markB:number,durationA:number,durationB:number){
  if(![markA,markB,durationA,durationB].every(Number.isSafeInteger)||
    Math.min(markA,markB)<0||markA>=durationA||markB>=durationB)throw Error("Marks outside coverage")
  return {first:-Math.min(markA,markB)||0,last:Math.min(durationA-markA,durationB-markB)-1}
}
export function pairNotes(pair:Pair,relative:number,inset:boolean){
 return {format:"Kinseso camera comparison v1",kind:inset?"Inset":"Side by side",
  scope:"Local visual derivative. Times are requested playback offsets, not absolute times. No clock or cloud verification.",
  relativeMs:relative,
  sources:pair.map(({view,sha256,from=0,file})=>({view,sha256,bytes:file.size,anchorMs:from,requestedMs:from+relative}))}
}
