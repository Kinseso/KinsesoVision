// Deliberately self-contained rehearsal: no address, phone, OTP secret, credentials,
// persistence, external transport, or real account identifier exists in this module.
export const DEMO_OWNER="fictional-owner" as const
export const DEMO_DESTINATION="fixture-destination" as const
export const DEMO_MESSAGE="TRUSTCLOUD TEST: Open your private dashboard to review an example warning."
export const DEMO_EVENTS=["example-upload-expiry","example-upload-mismatch","example-stored-mismatch","example-extra"] as const
export type DemoEvent=typeof DEMO_EVENTS[number]
export type MockOutcome="carrier-delivered"|"failed"|"unknown"
type VerifyOutcome="approved"|"rejected"|"unknown"
type MockAdapter={
 verify:(destination:typeof DEMO_DESTINATION,result:VerifyOutcome)=>VerifyOutcome
 message:(destination:typeof DEMO_DESTINATION,body:typeof DEMO_MESSAGE,result:MockOutcome)=>MockOutcome
}
const mock:MockAdapter={
 verify:(_destination,result)=>result,
 message:(_destination,_body,result)=>result
}
const BUDGET=4, VERIFY_LIMIT=2
type Entry={event:DemoEvent;result:MockOutcome}
export type SmsLab={
 owner:typeof DEMO_OWNER; enabled:boolean; verified:boolean; consent:boolean;
 stopped:boolean; used:number; verifyAttempts:number; minute:number;
 lastSendMinute:number; entries:readonly Entry[]; notice:string
}
export function initialSmsLab():SmsLab{
 return {owner:DEMO_OWNER,enabled:false,verified:false,consent:false,stopped:false,used:0,verifyAttempts:0,minute:0,lastSendMinute:-1,entries:[],notice:"Real SMS is unavailable. Enable this fictional rehearsal to start."}
}
export const labBudget=BUDGET
export type LabAction={actor:string}&(
 {type:"enable"|"disable"|"consent"|"revoke"|"stop"|"advance"|"reset"}|
 {type:"verify";result:VerifyOutcome}|
 {type:"send";event:DemoEvent;result:MockOutcome}
)
export function smsLab(state:SmsLab,action:LabAction):SmsLab{
 // This is a simulation boundary, not an actual authenticated server route.
 if(action.actor!==state.owner)return state
 const say=(notice:string):SmsLab=>({...state,notice})
 const reserve=()=>({...state,used:state.used+1})
 switch(action.type){
 case "reset":return initialSmsLab()
 case "enable":return {...state,enabled:true,notice:"Fictional rehearsal enabled. No real delivery channel has been activated."}
 case "disable":return {...state,enabled:false,consent:false,notice:"Example channel disabled and consent withdrawn."}
 case "advance":return {...state,minute:state.minute+1,notice:"Advanced the fictional clock by one minute."}
 case "revoke":return {...state,consent:false,notice:"Example permission withdrawn. New example sends are blocked."}
 case "stop":return {...state,consent:false,stopped:true,notice:"Example STOP recorded. This destination is suppressed until the entire fictional exercise is reset."}
 case "consent":
  if(!state.enabled||!state.verified||state.stopped)return say("Blocked: enable the rehearsal and verify the fixture, with no STOP suppression.")
  return {...state,consent:true,notice:"Example security SMS permission recorded for this fixture only."}
 case "verify":{
  if(!state.enabled||state.stopped)return say("Blocked: the example channel is disabled or stopped.")
  if(state.verified)return say("The example destination is already verified.")
  if(state.verifyAttempts>=VERIFY_LIMIT)return say("Blocked: example verification attempt limit reached.")
  if(state.used>=BUDGET)return say("Blocked: no example budget remains.")
  if(!["approved","rejected","unknown"].includes(action.result))return say("Invalid example verification result.")
  const result=mock.verify(DEMO_DESTINATION,action.result)
  return {...reserve(),verifyAttempts:state.verifyAttempts+1,verified:result==="approved",notice:result==="approved"?"Mock verification approved. No code or phone was used.":result==="rejected"?"Mock verification rejected. No consent granted.":"Mock verification uncertain. No consent granted."}
 }
 case "send":{
  if(!state.enabled||!state.verified||!state.consent||state.stopped)return say("Blocked: example SMS needs an enabled, verified and opted-in destination without STOP.")
  if(!DEMO_EVENTS.includes(action.event)||!["carrier-delivered","failed","unknown"].includes(action.result))return say("Invalid example event or outcome.")
  if(state.entries.some(entry=>entry.event===action.event))return say("Blocked: duplicate event. No automatic retry, including uncertain outcomes.")
  if(state.lastSendMinute===state.minute)return say("Blocked: example cooldown. Advance the fictional clock before attempting another event.")
  if(state.used>=BUDGET)return say("Blocked: no example budget remains.")
  // Reserve first: an ambiguous outcome consumes a unit because acceptance may have occurred.
  const next=reserve(),result=mock.message(DEMO_DESTINATION,DEMO_MESSAGE,action.result)
  return {...next,lastSendMinute:state.minute,entries:[...state.entries,{event:action.event,result}],notice:result==="carrier-delivered"?"Mock carrier delivery report. It is not evidence of handset reading or acknowledgement.":result==="failed"?"Mock failure. Reserved unit retained conservatively; no automatic resend.":"Mock unknown acceptance. Reserved unit retained; do not retry automatically."}
 }
 }
}
