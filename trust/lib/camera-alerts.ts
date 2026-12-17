// Times on both sides of an interruption are from the server. A capture
// timestamp is supplied by the camera and cannot establish the time of a loss.
export type CameraSignal = {
  id:string; label:string; armed:boolean; lastSeen?:number; status:string
}
export type Interruption = {
  id:string; title:string; created:number; lastSeen:number; device:string
  status:"Review"|"Confirmed"|"Rejected"
  clipState:"none"|"unavailable"|"expired"|"listed"
  capture:number|null; until:number|null
}
export type Observation = {checked:number; interruptions:Interruption[]}

export function signalBack(camera:CameraSignal|undefined,item:Interruption,checked:number){
  return !!camera && camera.id===item.device && camera.armed && !!camera.lastSeen &&
    camera.lastSeen>=item.created && camera.lastSeen>item.lastSeen &&
    camera.lastSeen<=checked && checked-camera.lastSeen<=30000
}

// Only an interruption that arrived after a previous successful check can
// trigger a chime. Changes to review decisions and expiry dates stay silent.
export function newInterruptions(previous:Observation|undefined,next:Observation){
  if(!previous||previous.checked>next.checked)return []
  const known=new Set(previous.interruptions.map(x=>x.id))
  return next.interruptions.filter(x=>x.created>=previous.checked&&x.created<=next.checked&&
    x.status==="Review"&&!known.has(x.id))
}

export function recordingGap(capture:number|null,lastSeen:number){
  if(!capture||!Number.isFinite(capture)||!lastSeen)return ""
  const diff=lastSeen-capture
  if(diff<0)return "After the last signal"
  if(diff<60000)return "Less than a minute before the last signal"
  const minutes=Math.floor(diff/60000)
  const hours=Math.floor(minutes/60)
  const days=Math.floor(hours/24)
  const units=days?days+"d "+hours%24+"h":hours?hours+"h "+minutes%60+"m":minutes+"m"
  return units+" before the last signal"
}
