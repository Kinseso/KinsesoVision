import {modeTasks,type CareMode,type Shift,type Status} from "./care-operations.ts"
type Cue={status:Exclude<Status,"not-reviewed">;hint:string}
type Scenario={id:string;title:string;shift:Shift;intro:string;cues:readonly Cue[]}
const ready=(hint:string):Cue=>({status:"ready",hint})
const follow=(hint:string):Cue=>({status:"follow-up",hint})
const residential:readonly Scenario[]=[
 {id:"residential-day",title:"Day-shift stock and premises review",shift:"day",intro:"Fictional day-shift operations. Review each non-clinical cue.",cues:[
  ready("The fictional inventory list is marked complete."),follow("A sample equipment availability check is still open."),ready("Communal-area housekeeping is marked reviewed."),follow("A fictional maintenance request has no acknowledgement."),ready("The fictional training reminder is recorded."),ready("The sample rota query has been answered.")
 ]},
 {id:"residential-evening",title:"Evening-shift follow-up review",shift:"evening",intro:"The next fictional team receives six status cues.",cues:[
  follow("The sample supply inventory has an unresolved quantity query."),ready("The fictional equipment availability check is complete."),ready("Sample housekeeping status is recorded."),ready("The maintenance request is marked acknowledged."),follow("A sample training reminder is outstanding."),ready("The rota-cover query is marked answered.")
 ]},
 {id:"residential-night",title:"Night-shift handover review",shift:"night",intro:"Review the fictional operational status before a practice handover.",cues:[
  ready("The fictional supply check is recorded."),ready("Sample equipment availability is confirmed in the scenario."),follow("A housekeeping query is still open."),ready("The maintenance query is acknowledged."),ready("The training reminder is recorded."),follow("The fictional rota-cover query awaits a response.")
 ]}
]
const home:readonly Scenario[]=[
 {id:"home-day",title:"Home-visit window and access review",shift:"day",intro:"Fictional scheduling practice only; no actual visit, person, property or contact.",cues:[
  ready("The sample visit-window arrangement is marked reviewed."),follow("The fictional access arrangement is not confirmed; note follow-up with coordinator under organisation procedure."),ready("A sample consent boundary is acknowledged; this is not real consent."),ready("No late or missed visit is flagged in this fictional case."),ready("The fictional coordinator handover is documented."),follow("One sample unresolved action needs review.")
 ]},
 {id:"home-evening",title:"Fictional late visit and coordinator handover",shift:"evening",intro:"A simulated scheduling status needs review; never create or report a real visit here.",cues:[
  ready("The fictional window is recorded."),ready("The sample access boundary is acknowledged."),ready("The scenario records acknowledgement of consent boundary only."),follow("The fictional visit is flagged late; record follow-up through the approved organisational procedure."),follow("The fictional coordinator handoff is still pending."),ready("The sample unresolved-action review is recorded.")
 ]},
 {id:"home-night",title:"Missed-visit and consent-boundary rehearsal",shift:"night",intro:"A fictional missed-visit flag and unresolved boundaries are cues, not real events.",cues:[
  ready("The sample visit schedule is reviewed."),ready("The fictional access arrangement is marked reviewed."),follow("The sample consent boundary needs acknowledgement; use authorised procedures, no actual consent information."),follow("A fictional missed-visit flag needs coordinator review under organisational procedure."),ready("The sample coordinator handover is marked received."),follow("The fictional unresolved action still needs review.")
 ]}
]
export const scenarios=(mode:CareMode)=>mode==="home-visit"?home:residential
export function comparison(mode:CareMode,id:string,checks:Status[]){
 const scenario=scenarios(mode).find(s=>s.id===id)
 if(!scenario||checks.length!==6||checks.some(s=>s==="not-reviewed"))return null
 return {matched:checks.filter((s,i)=>s===scenario.cues[i].status).length,missedFollowUps:checks.filter((s,i)=>s!=="follow-up"&&scenario.cues[i].status==="follow-up").length,scenario}
}
const watermark="FICTIONAL TRAINING ONLY — NOT A CARE RECORD, SAFETY CERTIFICATION OR STAFF ASSESSMENT"
export function rehearsalText(mode:CareMode,id:string,shift:Shift,checks:Status[]){
 if(checks.length!==6||checks.some(s=>s==="not-reviewed"))return null
 const setting=mode==="home-visit"?"Fictional domiciliary / home-visit practice":"Fictional residential care-home practice"
 const scenario=scenarios(mode).find(s=>s.id===id)
 return [watermark,setting,scenario?.title||"Unguided fictional practice","Fictional practice window: "+shift,
  ...modeTasks(mode).map((task,i)=>task.label+": "+(checks[i]==="ready"?"Ready in scenario":"Follow-up in scenario")),
  "No real people, visits, consent, safety findings, certification or notification. Use authorised organisational procedures for actual concerns.",watermark].join("\n")+"\n"
}
