export type ClipIdentity={device:string;capture:number;bytes:number;sha256:string}
export class RecordingHold extends Error {}
export function verifyReceipt(receipt:Record<string,unknown>,clip:ClipIdentity,id:string,now=Date.now()){
 if(!id||receipt.id!==id||receipt.device!==clip.device||
    receipt.sequence!==clip.capture||receipt.capture!==clip.capture||
    receipt.bytes!==clip.bytes||receipt.sha256!==clip.sha256||
    receipt.status!=="Verified"||typeof receipt.verified!=="number"||
    !Number.isSafeInteger(receipt.verified)||receipt.verified<=0||
    typeof receipt.until!=="number"||!Number.isSafeInteger(receipt.until)||receipt.until<=now)
  throw new RecordingHold("Cloud receipt did not match this clip or has expired.")
}
export function retryDelay(attempt:number){
 return Math.min(300000,1000*2**Math.min(attempt,9))
}
