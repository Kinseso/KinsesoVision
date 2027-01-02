// Fixed fictional examples, not detection, classification or dispatch.
export const incidentChoices=["Urgent safety threat","Fire","Road accident","Medical emergency"] as const
export const alertChoices=["Text message example","Sound test only","Text and sound example"] as const
export type IncidentChoice=typeof incidentChoices[number]
export type AlertChoice=typeof alertChoices[number]
export type ActualLocation="unknown"|"uk"|"elsewhere"
export function callDetails(location:unknown){
 return location==="uk"?{label:"Call emergency services in the UK (999)",href:"tel:999",alternate:"112 is also an emergency number in the UK."}:null
}
export function localTestDraft(incident:unknown,preference:unknown){
 if(!incidentChoices.includes(incident as IncidentChoice)||!alertChoices.includes(preference as AlertChoice))return null
 return {text:"TEST ONLY – Kinseso owner alert example. Sample report: "+incident+". This is a practice message; no contact or emergency service has been notified.",status:"Draft only · not sent",maskedOwner:"•••• 1234 (fictional example)"}
}
export type DispatchStatus={enabled:false;mode:"disabled";delivery:"not-sent";reason:"approval-required"}
// No emergency number, recipient, URI, credentials, personal data or transport
// can be supplied to this permanently disabled boundary.
export function disabledEmergencyDispatch(method:string){
 const status:DispatchStatus={enabled:false,mode:"disabled",delivery:"not-sent",reason:"approval-required"}
 return Response.json(status,{status:method==="GET"?200:403,headers:{"Cache-Control":"private, no-store"}})
}
