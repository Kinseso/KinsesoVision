import {createHash,randomUUID} from "node:crypto"
import type {DatabaseSync} from "node:sqlite"
import {subscription,type Subscription} from "./background.ts"
import {encrypt,decrypt,pair} from "./signing.ts"

// Separate device consent from camera, security, calls and delivery subscriptions.
export const REMINDER_DEVICE="assistant_reminder_device", REMINDER_JOB="assistant_reminder_job"
export const HOP=6*86400000, DEVICE_LIFE=90*86400000, LATE=15*60000
export function reminderDeliveryEnabled(env:Record<string,string|undefined>,secret:string,alerts:boolean,maintenance:boolean){
 return env.KSEE_REMINDER_DELIVERY_ENABLED==="true"&&secret.length>=32&&env.VERCEL==="1"&&env.VERCEL_ENV==="production"&&env.VERCEL_GIT_COMMIT_REF==="main"&&alerts&&!maintenance
}

const MAX_PENDING=1000
const digest=(s:string)=>createHash("sha256").update(s).digest("hex")
const uuid=(s:unknown)=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s)
const ref=(s:unknown)=>typeof s==="string"&&s.length>0&&s.length<200
const ms=(n:unknown)=>Number.isSafeInteger(n)&&Number(n)>0
const fail:(status:number,message:string)=>never=(status,message)=>{throw {status,message}}
export type ReminderStage={owner:string;id:string;nonce:string;stage:number;issued:number}
export type ReminderStatus="pending"|"queued"|"attempted"|"accepted"|"failed"|"cancelled"
type Job={nonce:string;device:string;generation:string;due:number;stage:number;previous?:number;status:ReminderStatus;at?:number}
type Device={generation:string;box:string}
type Row<T>={id:string;body:T;created:number}
export type ReminderPublish={type:"publish";tick:ReminderStage;token:string;key:string;delay:number}
export type ReminderPush={type:"push";tick:ReminderStage;subscription:Subscription;device:string;generation:string}
export type ReminderWork=ReminderPublish|ReminderPush
export type ReminderInternal={kind:"tick";tick:ReminderStage}|{kind:"queued";tick:ReminderStage}|{kind:"delivered";tick:ReminderStage;accepted:boolean;expired:boolean;device:string;generation:string}
export function parseReminderTick(secret:string,message:unknown,now=Date.now()):ReminderStage|undefined{
 if(typeof message!=="string"||message.length>1400||!/^[A-Za-z0-9_-]+$/.test(message)||Buffer.from(message,"base64url").toString("base64url")!==message)return
 try{
  const t=decrypt(secret,"ksee-reminder-queue",message) as ReminderStage
  if(ref(t.owner)&&uuid(t.id)&&uuid(t.nonce)&&ms(t.stage)&&ms(t.issued)&&t.issued<=now+60000&&now-t.issued<=7*86400000+60000&&t.stage<=t.issued+HOP+60000)return t
 }catch{/* Invalid, stale or from another deployment environment. */}
}

export function reminderSystem(db:DatabaseSync,secret:string,enabled:boolean,dispatch:(job:ReminderWork)=>void,now=Date.now()){
 const allowed=(owner:string)=>enabled&&!db.prepare("SELECT 1 FROM records WHERE tenant=? AND kind='settings' AND id='me' AND json_extract(body,'$.alerts')=0").get(owner)
 const read=<T>(owner:string,kind:string,id:string):Row<T>|undefined=>{
  const row=db.prepare("SELECT id,body,created FROM records WHERE tenant=? AND kind=? AND id=?").get(owner,kind,id) as {id:string;body:string;created:number}|undefined
  return row?{...row,body:JSON.parse(row.body)}:undefined
 }
 const rows=<T>(owner:string,kind:string):Row<T>[]=>(db.prepare("SELECT id,body,created FROM records WHERE tenant=? AND kind=? ORDER BY created DESC LIMIT 100").all(owner,kind) as unknown as {id:string;body:string;created:number}[]).map(r=>({...r,body:JSON.parse(r.body)}))
 const save=(owner:string,kind:string,id:string,body:object)=>db.prepare("INSERT INTO records(tenant,kind,id,body,created) VALUES(?,?,?,?,?) ON CONFLICT(tenant,kind,id) DO UPDATE SET body=excluded.body,created=excluded.created,revision=revision+1").run(owner,kind,id,JSON.stringify(body),now)
 const drop=(owner:string,kind:string,id:string)=>db.prepare("DELETE FROM records WHERE tenant=? AND kind=? AND id=?").run(owner,kind,id)
 const device=(owner:string,id:string)=>{const row=read<Device>(owner,REMINDER_DEVICE,id);return row&&row.created+DEVICE_LIFE>now?row:undefined}
 const item=(owner:string,id:string)=>read<{kind:string;status:string;due?:number}>(owner,"assistant_workspace",id)
 const job=(owner:string,id:string)=>read<Job>(owner,REMINDER_JOB,id)?.body
 function publish(owner:string,id:string,j:Job){
  const tick={owner,id,nonce:j.nonce,stage:j.stage,issued:now}
  const token=encrypt(secret,"ksee-reminder-queue",tick)
  dispatch({type:"publish",tick,token,key:digest([owner,id,j.nonce,j.stage].join(":")),delay:Math.max(0,Math.ceil((j.stage-now)/1000))})
 }
 function cancelled(owner:string,id:string,j:Job){save(owner,REMINDER_JOB,id,{...j,status:"cancelled",at:now})}
 function validJob(owner:string,id:string,j:Job){
  const reminder=item(owner,id),d=device(owner,j.device)
  return allowed(owner)&&reminder?.body.kind==="reminder"&&reminder.body.status==="open"&&reminder.body.due===j.due&&d?.body.generation===j.generation?d:undefined
 }
 const view=(owner:string,id:string,j:Job)=>({id,status:(j.status==="pending"||j.status==="queued")&&j.due<now-LATE?"failed":(j.status==="pending"||j.status==="queued")&&!validJob(owner,id,j)?"cancelled":j.status,due:j.due,stage:j.stage,device:j.device,...(j.at?{at:j.at}:{})})
 function state(owner:string){
  return {enabled:allowed(owner),publicKey:pair(secret,"ksee-reminder-alerts").publicKey,
   devices:rows<Device>(owner,REMINDER_DEVICE).filter(d=>d.created+DEVICE_LIFE>now).map(d=>({id:d.id,until:d.created+DEVICE_LIFE})),
   jobs:rows<Job>(owner,REMINDER_JOB).map(r=>view(owner,r.id,r.body))}
 }
 function connect(owner:string,input:unknown){
  if(!allowed(owner))fail(503,"Background reminders unavailable. Enable alerts first.")
  const sub=subscription(input as Subscription),id=digest(sub.endpoint)
  const prior=device(owner,id)
  if(!prior&&rows<Device>(owner,REMINDER_DEVICE).filter(d=>d.created+DEVICE_LIFE>now).length>=3)fail(409,"Disconnect a reminder device first")
  // Only the last explicitly opted-in member can receive reminders on this subscription.
  db.prepare("DELETE FROM records WHERE kind=? AND id=?").run(REMINDER_DEVICE,id)
  db.prepare("DELETE FROM records WHERE kind=? AND created<=?").run(REMINDER_DEVICE,now-DEVICE_LIFE)
  save(owner,REMINDER_DEVICE,id,{generation:prior?.body.generation??randomUUID(),box:encrypt(secret,"ksee-reminder-device/"+owner,sub)})
  return state(owner)
 }
 function disconnect(owner:string,id:string){
  if(id==="all")db.prepare("DELETE FROM records WHERE tenant=? AND kind=?").run(owner,REMINDER_DEVICE)
  else drop(owner,REMINDER_DEVICE,id)
  // Retain cancelled status, never reactivate old generation if browser reconnects later.
  for(const row of rows<Job>(owner,REMINDER_JOB))if((id==="all"||row.body.device===id)&&["pending","queued"].includes(row.body.status))cancelled(owner,row.id,row.body)
  return state(owner)
 }
 function schedule(owner:string,id:string,deviceId:string){
  const r=item(owner,id),d=device(owner,deviceId)
  if(!allowed(owner)||!d)fail(403,"Connect this private browser and enable alerts first")
  if(!r||r.body.kind!=="reminder"||r.body.status!=="open"||!ms(r.body.due))fail(404,"Open reminder unavailable")
  const due=Number(r.body.due)
  const prior=job(owner,id)
  // Once a delivery has been attempted it cannot be replayed, even after uncertain transport.
  if(prior&&["attempted","accepted","failed"].includes(prior.status))fail(409,"Delivery already attempted; inspect the reminder")
  if(due<=now-LATE)fail(409,"Reminder is overdue; create a new future reminder")
  if(due>=d.created+DEVICE_LIFE)fail(409,"Reminder falls after device consent expires; renew later")
  if(prior&&prior.device===deviceId&&prior.generation===d.body.generation&&prior.due===due&&["pending","queued"].includes(prior.status)){
   // Retry publication of the exact pending/stalled stage only, never replay delivery.
   if(prior.status==="pending"||prior.stage<=now-LATE)publish(owner,id,prior)
   return state(owner)
  }
  if(!prior||!["pending","queued"].includes(prior.status)){
   const n=db.prepare("SELECT count(*) AS n FROM records WHERE kind=? AND json_extract(body,'$.status') IN ('pending','queued') AND json_extract(body,'$.due')>?").get(REMINDER_JOB,now-LATE) as {n:number}
   if(Number(n.n)>=MAX_PENDING)fail(409,"Background reminder capacity reached; retry later")
  }
  const j:Job={nonce:randomUUID(),device:deviceId,generation:d.body.generation,due,stage:Math.min(due,now+HOP),status:"pending"}
  save(owner,REMINDER_JOB,id,j)
  publish(owner,id,j)
  return state(owner)
 }
 function unschedule(owner:string,id:string){
  const j=job(owner,id)
  if(j&&["pending","queued"].includes(j.status))cancelled(owner,id,j)
  return state(owner)
 }
 function forget(owner:string,id:string){drop(owner,REMINDER_JOB,id)}
 function tick(t:ReminderStage){
  const j=job(t.owner,t.id)
  if(!j||j.nonce!==t.nonce||!["pending","queued"].includes(j.status))return "ignored"
  if(t.stage!==j.stage){
   // A previous checkpoint may retry after its next-stage publish failed.
   if(t.stage===j.previous&&j.status==="pending"&&validJob(t.owner,t.id,j))publish(t.owner,t.id,j)
   return "ignored"
  }
  const d=validJob(t.owner,t.id,j)
  if(!d){cancelled(t.owner,t.id,j);return "ignored"}
  if(now<j.stage)return "retry"
  if(now<j.due){
   const next:Job={...j,previous:j.stage,stage:Math.min(j.due,now+HOP),status:"pending"}
   save(t.owner,REMINDER_JOB,t.id,next);publish(t.owner,t.id,next);return "scheduled"
  }
  if(now-j.due>LATE){save(t.owner,REMINDER_JOB,t.id,{...j,status:"failed",at:now});return "ignored"}
  let sub:Subscription
  try{sub=subscription(decrypt(secret,"ksee-reminder-device/"+t.owner,d.body.box))}
  catch{save(t.owner,REMINDER_JOB,t.id,{...j,status:"failed",at:now});return "ignored"}
  // Commit an at-most-once claim BEFORE network transport. Crashes/uncertain delivery are visible and never automatically retried.
  save(t.owner,REMINDER_JOB,t.id,{...j,status:"attempted",at:now})
  dispatch({type:"push",tick:t,subscription:sub,device:j.device,generation:j.generation})
  return "claimed"
 }
 function receipt(action:Exclude<ReminderInternal,{kind:"tick"}>){
  const t=action.tick,j=job(t.owner,t.id)
  if(!j||j.nonce!==t.nonce||j.stage!==t.stage)return
  if(action.kind==="queued"&&j.status==="pending")save(t.owner,REMINDER_JOB,t.id,{...j,status:"queued"})
  if(action.kind==="delivered"&&j.status==="attempted"&&j.device===action.device&&j.generation===action.generation){
   save(t.owner,REMINDER_JOB,t.id,{...j,status:action.accepted?"accepted":"failed",at:now})
   if(action.expired&&device(t.owner,j.device)?.body.generation===j.generation)drop(t.owner,REMINDER_DEVICE,j.device)
  }
 }
 return {state,connect,disconnect,schedule,unschedule,forget,tick,receipt}
}
