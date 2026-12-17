import {caseClipLimit} from "./case-timeline.ts"
import {maxBundleBytes} from "./recovery.ts"

export type Candidate={
  id:string;device:string;capture:number;verified:number;bytes:number;until:number;sha256:string
}
export type ClipSearch={
  caseId:string;rev:number;checked:number;lastSeen:number;end:number
  endReason:"return"|"alert"|"search"
  linked:number;used:number;mainUnavailable:boolean;more:boolean;clips:Candidate[]
}

// Include a four-second segment already underway when the last check-in arrived.
// An older alert without a recorded return ends at detection. Never infer its
// recovery time from the camera's current status.
export function searchWindow(lastSeen:number,created:number,checked:number,returned?:number,waiting?:boolean){
  if(!Number.isSafeInteger(lastSeen)||lastSeen<=0||lastSeen>created||created>checked)return null
  const recovered=returned!==undefined&&Number.isSafeInteger(returned)&&returned>=created&&returned<=checked
  const endReason:ClipSearch["endReason"]=recovered?"return":waiting?"search":"alert"
  return {from:Math.max(1,lastSeen-4000),end:recovered?returned:waiting?checked:created,endReason}
}

export function fitsCase(result:ClipSearch,selection:Candidate[]){
  return !result.mainUnavailable && result.linked+selection.length<=caseClipLimit &&
    result.used+selection.reduce((sum,x)=>sum+x.bytes,0)<=maxBundleBytes
}
